-- Finance live hardening: atomic quote conversion, manual journals and correct loan instalment posting.
-- Existing financial records are intentionally not rewritten by this migration.

CREATE OR REPLACE FUNCTION public.convert_workspace_quote_to_invoice(
  p_workspace_id uuid,
  p_created_by uuid,
  p_quote_id uuid,
  p_invoice_number text,
  p_issue_date date,
  p_due_date date
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_quote public.quotes%rowtype;
  v_invoice public.invoices%rowtype;
  v_item_count integer;
  v_item_subtotal numeric(18,2);
  v_item_total numeric(18,2);
  v_items jsonb;
BEGIN
  IF p_workspace_id IS NULL OR p_created_by IS NULL OR p_quote_id IS NULL THEN
    RAISE EXCEPTION 'Workspace, creator and quotation are required';
  END IF;
  IF p_invoice_number IS NULL OR length(trim(p_invoice_number)) = 0 THEN
    RAISE EXCEPTION 'Invoice number is required';
  END IF;
  IF p_issue_date IS NULL THEN
    RAISE EXCEPTION 'Invoice issue date is required';
  END IF;
  IF p_due_date IS NOT NULL AND p_due_date < p_issue_date THEN
    RAISE EXCEPTION 'Due date cannot be earlier than issue date';
  END IF;

  SELECT q.*
    INTO v_quote
    FROM public.quotes q
   WHERE q.id = p_quote_id
     AND q.workspace_id = p_workspace_id
   FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Quotation not found in this workspace';
  END IF;
  IF v_quote.status <> 'accepted' THEN
    IF v_quote.status = 'converted' OR EXISTS (
      SELECT 1
        FROM public.invoices i
       WHERE i.workspace_id = p_workspace_id
         AND i.quote_id = p_quote_id
    ) THEN
      RAISE EXCEPTION 'Quotation has already been converted';
    END IF;
    RAISE EXCEPTION 'Only accepted quotations can be converted';
  END IF;
  IF EXISTS (
    SELECT 1
      FROM public.invoices i
     WHERE i.workspace_id = p_workspace_id
       AND i.quote_id = p_quote_id
  ) THEN
    RAISE EXCEPTION 'Quotation has already been linked to an invoice';
  END IF;
  IF v_quote.contact_id IS NULL OR NOT EXISTS (
    SELECT 1
      FROM public.business_contacts c
     WHERE c.id = v_quote.contact_id
       AND c.workspace_id = p_workspace_id
       AND c.contact_type = 'client'
  ) THEN
    RAISE EXCEPTION 'Quotation customer is not valid for this workspace';
  END IF;
  IF v_quote.currency !~ '^[A-Z]{3}$'
     OR COALESCE(v_quote.exchange_rate, 0) <= 0
     OR v_quote.subtotal < 0
     OR v_quote.tax_amount < 0
     OR ROUND(v_quote.total, 2) <> ROUND(v_quote.subtotal + v_quote.tax_amount, 2) THEN
    RAISE EXCEPTION 'Quotation totals or currency do not reconcile';
  END IF;

  SELECT COUNT(*)::integer,
         COALESCE(SUM(ROUND(d.quantity * d.unit_price, 2)), 0)::numeric(18,2),
         COALESCE(SUM(d.line_total), 0)::numeric(18,2)
    INTO v_item_count, v_item_subtotal, v_item_total
    FROM public.document_items d
   WHERE d.workspace_id = p_workspace_id
     AND d.document_type = 'quote'
     AND d.quote_id = p_quote_id
     AND d.invoice_id IS NULL;

  IF v_item_count < 1 OR v_item_count > 100 THEN
    RAISE EXCEPTION 'Quotation must contain between 1 and 100 items';
  END IF;
  IF ROUND(v_item_subtotal, 2) <> ROUND(v_quote.subtotal, 2)
     OR ROUND(v_item_total, 2) <> ROUND(v_quote.total, 2) THEN
    RAISE EXCEPTION 'Quotation line items do not reconcile with its saved totals';
  END IF;

  INSERT INTO public.invoices (
    workspace_id, invoice_number, contact_id, quote_id, issue_date, due_date,
    currency, exchange_rate, subtotal, tax_amount, total, amount_paid,
    status, notes, created_by
  ) VALUES (
    p_workspace_id, trim(p_invoice_number), v_quote.contact_id, v_quote.id,
    p_issue_date, p_due_date, v_quote.currency, v_quote.exchange_rate,
    v_quote.subtotal, v_quote.tax_amount, v_quote.total, 0,
    'draft', v_quote.notes, p_created_by
  )
  RETURNING * INTO v_invoice;

  INSERT INTO public.document_items (
    workspace_id, document_type, invoice_id, quote_id,
    description, quantity, unit_price, tax_rate, line_total
  )
  SELECT d.workspace_id, 'invoice', v_invoice.id, NULL,
         d.description, d.quantity, d.unit_price, d.tax_rate, d.line_total
    FROM public.document_items d
   WHERE d.workspace_id = p_workspace_id
     AND d.document_type = 'quote'
     AND d.quote_id = p_quote_id
     AND d.invoice_id IS NULL
   ORDER BY d.created_at, d.id;

  SELECT COALESCE(
           jsonb_agg(
             jsonb_build_object(
               'description', d.description,
               'quantity', d.quantity,
               'unit_price', d.unit_price,
               'tax_rate', d.tax_rate,
               'line_total', d.line_total
             ) ORDER BY d.created_at, d.id
           ),
           '[]'::jsonb
         )
    INTO v_items
    FROM public.document_items d
   WHERE d.workspace_id = p_workspace_id
     AND d.document_type = 'invoice'
     AND d.invoice_id = v_invoice.id;

  UPDATE public.quotes
     SET status = 'converted',
         updated_at = now()
   WHERE id = p_quote_id
     AND workspace_id = p_workspace_id;

  RETURN jsonb_build_object(
    'invoice', to_jsonb(v_invoice),
    'document_items', v_items,
    'converted_quote_id', p_quote_id
  );
END;
$function$;

REVOKE ALL ON FUNCTION public.convert_workspace_quote_to_invoice(uuid, uuid, uuid, text, date, date) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.convert_workspace_quote_to_invoice(uuid, uuid, uuid, text, date, date) TO service_role;


CREATE OR REPLACE FUNCTION public.create_workspace_manual_journal(
  p_workspace_id uuid,
  p_created_by uuid,
  p_entry_date date,
  p_currency text,
  p_description text,
  p_source_type text,
  p_lines jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_line jsonb;
  v_account_id uuid;
  v_account_currency text;
  v_debit numeric(18,2);
  v_credit numeric(18,2);
  v_debit_total numeric(18,2) := 0;
  v_credit_total numeric(18,2) := 0;
  v_line_count integer := 0;
  v_entry_id uuid;
  v_entry_no text;
  v_entry public.accounting_journal_entries%rowtype;
BEGIN
  IF p_workspace_id IS NULL OR p_created_by IS NULL OR p_entry_date IS NULL THEN
    RAISE EXCEPTION 'Workspace, creator and entry date are required';
  END IF;
  IF p_currency IS NULL OR p_currency !~ '^[A-Z]{3}$' THEN
    RAISE EXCEPTION 'Invalid journal currency';
  END IF;
  IF p_description IS NULL OR length(trim(p_description)) = 0 THEN
    RAISE EXCEPTION 'Journal description is required';
  END IF;
  IF p_source_type NOT IN ('manual', 'opening_balance', 'adjustment') THEN
    RAISE EXCEPTION 'Invalid journal entry type';
  END IF;
  IF jsonb_typeof(p_lines) <> 'array'
     OR jsonb_array_length(p_lines) < 2
     OR jsonb_array_length(p_lines) > 30 THEN
    RAISE EXCEPTION 'A journal entry needs between 2 and 30 lines';
  END IF;

  FOR v_line IN SELECT value FROM jsonb_array_elements(p_lines)
  LOOP
    v_line_count := v_line_count + 1;
    BEGIN
      v_account_id := (v_line->>'account_id')::uuid;
      v_debit := ROUND(COALESCE(NULLIF(v_line->>'debit', '')::numeric, 0), 2);
      v_credit := ROUND(COALESCE(NULLIF(v_line->>'credit', '')::numeric, 0), 2);
    EXCEPTION WHEN OTHERS THEN
      RAISE EXCEPTION 'Journal line % has invalid account or amount values', v_line_count;
    END;

    IF v_debit < 0 OR v_credit < 0
       OR v_debit > 1000000000000 OR v_credit > 1000000000000
       OR ((v_debit > 0) = (v_credit > 0)) THEN
      RAISE EXCEPTION 'Each journal line must have either a positive debit or a positive credit';
    END IF;

    SELECT a.currency::text
      INTO v_account_currency
      FROM public.accounting_accounts a
     WHERE a.id = v_account_id
       AND a.workspace_id = p_workspace_id
       AND a.is_active = true;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Choose active accounts belonging to this workspace';
    END IF;
    IF upper(trim(v_account_currency)) <> p_currency THEN
      RAISE EXCEPTION 'All journal accounts must use the journal currency';
    END IF;

    v_debit_total := v_debit_total + v_debit;
    v_credit_total := v_credit_total + v_credit;
  END LOOP;

  v_debit_total := ROUND(v_debit_total, 2);
  v_credit_total := ROUND(v_credit_total, 2);
  IF v_debit_total <= 0 OR v_debit_total <> v_credit_total THEN
    RAISE EXCEPTION 'Debits and credits must be equal and greater than zero before posting';
  END IF;

  v_entry_no := 'JE-' ||
    to_char(clock_timestamp() AT TIME ZONE 'Africa/Kampala', 'YYYYMMDDHH24MISS') ||
    '-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 6));

  INSERT INTO public.accounting_journal_entries (
    workspace_id, entry_number, entry_date, currency, description,
    source_type, status, created_by
  ) VALUES (
    p_workspace_id, v_entry_no, p_entry_date, p_currency, trim(p_description),
    p_source_type, 'draft', p_created_by
  ) RETURNING id INTO v_entry_id;

  FOR v_line IN SELECT value FROM jsonb_array_elements(p_lines)
  LOOP
    v_account_id := (v_line->>'account_id')::uuid;
    v_debit := ROUND(COALESCE(NULLIF(v_line->>'debit', '')::numeric, 0), 2);
    v_credit := ROUND(COALESCE(NULLIF(v_line->>'credit', '')::numeric, 0), 2);

    INSERT INTO public.accounting_journal_lines (
      workspace_id, journal_entry_id, account_id, description, debit, credit
    ) VALUES (
      p_workspace_id, v_entry_id, v_account_id,
      NULLIF(LEFT(trim(COALESCE(v_line->>'description', '')), 300), ''),
      v_debit, v_credit
    );
  END LOOP;

  UPDATE public.accounting_journal_entries
     SET status = 'posted',
         posted_at = now(),
         posted_by = p_created_by,
         updated_at = now()
   WHERE id = v_entry_id
     AND workspace_id = p_workspace_id
     AND status = 'draft'
  RETURNING * INTO v_entry;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'The journal could not be confirmed as posted';
  END IF;

  RETURN jsonb_build_object(
    'entry', to_jsonb(v_entry),
    'debit_total', v_debit_total,
    'credit_total', v_credit_total
  );
END;
$function$;

REVOKE ALL ON FUNCTION public.create_workspace_manual_journal(uuid, uuid, date, text, text, text, jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_workspace_manual_journal(uuid, uuid, date, text, text, text, jsonb) TO service_role;


CREATE OR REPLACE FUNCTION public.post_jbcs_other_source_to_ledger(
  p_workspace_id uuid,
  p_source_table text,
  p_source_id uuid,
  p_user_id uuid,
  p_debit_account_code text,
  p_credit_account_code text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_amount numeric := 0;
  v_tax numeric := 0;
  v_subtotal numeric := 0;
  v_principal numeric := 0;
  v_interest numeric := 0;
  v_fees numeric := 0;
  v_date date;
  v_currency char(3);
  v_description text;
  v_reference text;
  v_status text;
  v_linked_expense uuid;
  v_debit_id uuid;
  v_credit_id uuid;
  v_tax_id uuid;
  v_interest_id uuid;
  v_entry_id uuid;
  v_entry_no text;
  v_existing public.accounting_journal_sources%rowtype;
BEGIN
  IF p_source_table NOT IN (
    'expenses', 'supplier_payments', 'business_loans', 'business_loan_installments',
    'owner_income_entries', 'owner_commission_payments', 'sales_receipts',
    'business_obligations', 'business_obligation_payments'
  ) THEN
    RAISE EXCEPTION 'Unsupported accounting source type';
  END IF;

  SELECT s.*
    INTO v_existing
    FROM public.accounting_journal_sources s
   WHERE s.workspace_id = p_workspace_id
     AND s.source_table = p_source_table
     AND s.source_id = p_source_id;
  IF FOUND THEN
    RETURN jsonb_build_object('journal_entry_id', v_existing.journal_entry_id, 'already_posted', true);
  END IF;

  CASE p_source_table
    WHEN 'expenses' THEN
      SELECT e.amount, e.expense_date, e.currency, e.description, e.category
        INTO v_amount, v_date, v_currency, v_description, v_reference
        FROM public.expenses e
       WHERE e.id = p_source_id AND e.workspace_id = p_workspace_id;

    WHEN 'supplier_payments' THEN
      SELECT p.amount, p.payment_date, p.currency, 'Supplier payment',
             COALESCE(p.payment_reference, p.id::text), p.expense_id
        INTO v_amount, v_date, v_currency, v_description, v_reference, v_linked_expense
        FROM public.supplier_payments p
       WHERE p.id = p_source_id AND p.workspace_id = p_workspace_id;
      IF v_linked_expense IS NOT NULL AND NOT EXISTS (
        SELECT 1 FROM public.accounting_journal_sources s
         WHERE s.workspace_id = p_workspace_id
           AND s.source_table = 'expenses'
           AND s.source_id = v_linked_expense
      ) THEN
        RAISE EXCEPTION 'Post the linked expense first before posting its supplier payment';
      END IF;
      IF v_linked_expense IS NOT NULL AND p_debit_account_code <> '2000' THEN
        RAISE EXCEPTION 'This supplier payment is linked to a posted expense; debit Accounts Payable (2000) to avoid counting the expense twice';
      END IF;

    WHEN 'business_loans' THEN
      SELECT l.original_principal, l.start_date, l.currency,
             'Loan received: ' || l.loan_name, l.lender_name
        INTO v_amount, v_date, v_currency, v_description, v_reference
        FROM public.business_loans l
       WHERE l.id = p_source_id AND l.workspace_id = p_workspace_id;

    WHEN 'business_loan_installments' THEN
      SELECT i.amount_paid, i.principal_due, i.interest_due, i.fees_due,
             COALESCE(i.paid_date, i.due_date), l.currency,
             'Loan installment ' || i.installment_number || ' — ' || l.loan_name,
             COALESCE(i.payment_reference, l.lender_name)
        INTO v_amount, v_principal, v_interest, v_fees, v_date, v_currency, v_description, v_reference
        FROM public.business_loan_installments i
        JOIN public.business_loans l
          ON l.id = i.loan_id AND l.workspace_id = i.workspace_id
       WHERE i.id = p_source_id AND i.workspace_id = p_workspace_id;
      IF COALESCE(v_amount, 0) <= 0 THEN
        RAISE EXCEPTION 'Only installments with an actual amount paid can be posted';
      END IF;
      IF ROUND(COALESCE(v_principal, 0) + COALESCE(v_interest, 0) + COALESCE(v_fees, 0), 2)
         <> ROUND(v_amount, 2) THEN
        RAISE EXCEPTION 'Loan installment principal, interest and fees do not reconcile with amount paid';
      END IF;
      IF p_debit_account_code <> '2100' THEN
        RAISE EXCEPTION 'For a loan installment, choose Loans Payable (2100) as the debit account';
      END IF;
      IF p_credit_account_code NOT IN ('1000', '1010', '1020') THEN
        RAISE EXCEPTION 'For a loan installment, choose Cash (1000), Bank (1010) or Mobile Money (1020) as the credit account';
      END IF;

    WHEN 'owner_income_entries' THEN
      SELECT o.amount_received, o.earned_date, o.currency, o.description, o.recipient, o.status
        INTO v_amount, v_date, v_currency, v_description, v_reference, v_status
        FROM public.owner_income_entries o
       WHERE o.id = p_source_id AND o.workspace_id = p_workspace_id;
      IF COALESCE(v_amount, 0) <= 0 THEN
        RAISE EXCEPTION 'This owner-income record has no amount received to post';
      END IF;

    WHEN 'owner_commission_payments' THEN
      SELECT o.amount, o.payment_date, o.currency, 'Owner commission payment',
             COALESCE(o.payment_reference, o.id::text)
        INTO v_amount, v_date, v_currency, v_description, v_reference
        FROM public.owner_commission_payments o
       WHERE o.id = p_source_id AND o.workspace_id = p_workspace_id;

    WHEN 'sales_receipts' THEN
      SELECT r.total, r.subtotal, r.tax_amount, r.sale_date, r.currency,
             'Sales receipt ' || r.receipt_number, r.receipt_number
        INTO v_amount, v_subtotal, v_tax, v_date, v_currency, v_description, v_reference
        FROM public.sales_receipts r
       WHERE r.id = p_source_id AND r.workspace_id = p_workspace_id;
      IF ROUND(COALESCE(v_amount, 0), 2)
         <> ROUND(COALESCE(v_subtotal, 0) + COALESCE(v_tax, 0), 2) THEN
        RAISE EXCEPTION 'Sales receipt total does not reconcile with subtotal and tax';
      END IF;

    WHEN 'business_obligations' THEN
      SELECT o.original_amount, o.received_or_incurred_date, o.currency, o.description,
             COALESCE(o.reference_number, o.lender_name), o.source_expense_id
        INTO v_amount, v_date, v_currency, v_description, v_reference, v_linked_expense
        FROM public.business_obligations o
       WHERE o.id = p_source_id AND o.workspace_id = p_workspace_id;
      IF v_linked_expense IS NOT NULL THEN
        RAISE EXCEPTION 'This obligation is linked to an expense. Review the linked expense first to avoid duplicating the same cost';
      END IF;

    WHEN 'business_obligation_payments' THEN
      SELECT p.amount, p.principal_amount, p.interest_amount, p.payment_date, p.currency,
             'Obligation payment', COALESCE(p.payment_reference, p.id::text)
        INTO v_amount, v_principal, v_interest, v_date, v_currency, v_description, v_reference
        FROM public.business_obligation_payments p
       WHERE p.id = p_source_id AND p.workspace_id = p_workspace_id;
      IF v_principal IS NOT NULL OR v_interest IS NOT NULL THEN
        IF ROUND(COALESCE(v_principal, 0) + COALESCE(v_interest, 0), 2) <> ROUND(COALESCE(v_amount, 0), 2) THEN
          RAISE EXCEPTION 'Principal and interest amounts do not reconcile with the payment total';
        END IF;
      END IF;
  END CASE;

  IF v_date IS NULL OR v_currency IS NULL THEN
    RAISE EXCEPTION 'Source record not found in this workspace';
  END IF;
  IF COALESCE(v_amount, 0) <= 0 THEN
    RAISE EXCEPTION 'Source amount must be greater than zero';
  END IF;

  SELECT a.id INTO v_debit_id
    FROM public.accounting_accounts a
   WHERE a.workspace_id = p_workspace_id
     AND a.account_code = p_debit_account_code
     AND a.currency = v_currency
     AND a.is_active;
  SELECT a.id INTO v_credit_id
    FROM public.accounting_accounts a
   WHERE a.workspace_id = p_workspace_id
     AND a.account_code = p_credit_account_code
     AND a.currency = v_currency
     AND a.is_active;
  IF v_debit_id IS NULL OR v_credit_id IS NULL THEN
    RAISE EXCEPTION 'Select active debit and credit accounts for the source currency';
  END IF;
  IF v_debit_id = v_credit_id THEN
    RAISE EXCEPTION 'Debit and credit accounts must be different';
  END IF;

  IF p_source_table = 'sales_receipts' AND COALESCE(v_tax, 0) > 0 THEN
    SELECT a.id INTO v_tax_id
      FROM public.accounting_accounts a
     WHERE a.workspace_id = p_workspace_id
       AND a.account_code = '2200'
       AND a.currency = v_currency
       AND a.is_active;
    IF v_tax_id IS NULL THEN
      RAISE EXCEPTION 'Sales receipt includes tax; configure active Tax Payable account 2200 first';
    END IF;
  END IF;

  IF p_source_table = 'business_loan_installments'
     AND COALESCE(v_interest, 0) + COALESCE(v_fees, 0) > 0 THEN
    SELECT a.id INTO v_interest_id
      FROM public.accounting_accounts a
     WHERE a.workspace_id = p_workspace_id
       AND a.account_code = '5000'
       AND a.currency = v_currency
       AND a.is_active;
    IF v_interest_id IS NULL THEN
      RAISE EXCEPTION 'Activate Operating Expenses account 5000 for this currency to record loan interest and fees';
    END IF;
  ELSIF p_source_table = 'business_obligation_payments'
        AND v_principal IS NOT NULL
        AND v_interest IS NOT NULL
        AND COALESCE(v_interest, 0) > 0 THEN
    SELECT a.id INTO v_interest_id
      FROM public.accounting_accounts a
     WHERE a.workspace_id = p_workspace_id
       AND a.account_code = '5000'
       AND a.currency = v_currency
       AND a.is_active;
    IF v_interest_id IS NULL THEN
      RAISE EXCEPTION 'Activate Operating Expenses account 5000 for this currency to record loan interest';
    END IF;
  END IF;

  v_entry_no := 'AUTO-' || upper(substr(replace(p_source_id::text, '-', ''), 1, 18));
  INSERT INTO public.accounting_journal_entries (
    workspace_id, entry_number, entry_date, currency, description, source_type, status, created_by
  ) VALUES (
    p_workspace_id, v_entry_no, v_date, v_currency, COALESCE(v_description, p_source_table), 'system', 'draft', p_user_id
  ) RETURNING id INTO v_entry_id;

  IF p_source_table = 'business_loan_installments' THEN
    IF COALESCE(v_principal, 0) > 0 THEN
      INSERT INTO public.accounting_journal_lines (
        workspace_id, journal_entry_id, account_id, description, debit, credit
      ) VALUES (
        p_workspace_id, v_entry_id, v_debit_id, 'Loan principal repaid', v_principal, 0
      );
    END IF;
    IF COALESCE(v_interest, 0) + COALESCE(v_fees, 0) > 0 THEN
      INSERT INTO public.accounting_journal_lines (
        workspace_id, journal_entry_id, account_id, description, debit, credit
      ) VALUES (
        p_workspace_id, v_entry_id, v_interest_id, 'Loan interest and fees', COALESCE(v_interest, 0) + COALESCE(v_fees, 0), 0
      );
    END IF;
    INSERT INTO public.accounting_journal_lines (
      workspace_id, journal_entry_id, account_id, description, debit, credit
    ) VALUES (
      p_workspace_id, v_entry_id, v_credit_id, 'Loan installment paid', 0, v_amount
    );

  ELSIF p_source_table = 'sales_receipts' AND COALESCE(v_tax, 0) > 0 THEN
    INSERT INTO public.accounting_journal_lines (
      workspace_id, journal_entry_id, account_id, description, debit, credit
    ) VALUES
      (p_workspace_id, v_entry_id, v_debit_id, 'Receipt proceeds', v_amount, 0),
      (p_workspace_id, v_entry_id, v_credit_id, 'Sales revenue', 0, v_subtotal),
      (p_workspace_id, v_entry_id, v_tax_id, 'Tax payable', 0, v_tax);

  ELSIF p_source_table = 'business_obligation_payments'
        AND v_principal IS NOT NULL
        AND v_interest IS NOT NULL
        AND COALESCE(v_interest, 0) > 0 THEN
    IF COALESCE(v_principal, 0) > 0 THEN
      INSERT INTO public.accounting_journal_lines (
        workspace_id, journal_entry_id, account_id, description, debit, credit
      ) VALUES (
        p_workspace_id, v_entry_id, v_debit_id, 'Principal settlement', v_principal, 0
      );
    END IF;
    INSERT INTO public.accounting_journal_lines (
      workspace_id, journal_entry_id, account_id, description, debit, credit
    ) VALUES (
      p_workspace_id, v_entry_id, v_interest_id, 'Interest expense', v_interest, 0
    );
    INSERT INTO public.accounting_journal_lines (
      workspace_id, journal_entry_id, account_id, description, debit, credit
    ) VALUES (
      p_workspace_id, v_entry_id, v_credit_id, 'Payment made', 0, v_amount
    );

  ELSE
    INSERT INTO public.accounting_journal_lines (
      workspace_id, journal_entry_id, account_id, description, debit, credit
    ) VALUES
      (p_workspace_id, v_entry_id, v_debit_id, COALESCE(v_description, p_source_table), v_amount, 0),
      (p_workspace_id, v_entry_id, v_credit_id, COALESCE(v_description, p_source_table), 0, v_amount);
  END IF;

  UPDATE public.accounting_journal_entries
     SET status = 'posted', posted_at = now(), posted_by = p_user_id, updated_at = now()
   WHERE id = v_entry_id AND workspace_id = p_workspace_id;

  INSERT INTO public.accounting_journal_sources (
    workspace_id, journal_entry_id, source_table, source_id, source_reference, created_by
  ) VALUES (
    p_workspace_id, v_entry_id, p_source_table, p_source_id, v_reference, p_user_id
  );

  RETURN jsonb_build_object(
    'journal_entry_id', v_entry_id,
    'already_posted', false,
    'entry_number', v_entry_no
  );
END;
$function$;

REVOKE ALL ON FUNCTION public.post_jbcs_other_source_to_ledger(uuid, text, uuid, uuid, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.post_jbcs_other_source_to_ledger(uuid, text, uuid, uuid, text, text) TO service_role;
