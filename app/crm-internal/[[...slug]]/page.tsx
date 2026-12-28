import { notFound } from "next/navigation";
import type { ComponentType } from "react";
import CallCentrePage from "../../../apps/johden-crm/app/call-centre/page";
import AdvancedPage from "../../../apps/johden-crm/app/advanced/page";
import AlumniUpdatePage from "../../../apps/johden-crm/app/alumni-update/page";
import ForgotPasswordPage from "../../../apps/johden-crm/app/forgot-password/page";
import LeadCapturePage from "../../../apps/johden-crm/app/lead-capture/page";
import ResetPasswordPage from "../../../apps/johden-crm/app/reset-password/page";
import SetPasswordPage from "../../../apps/johden-crm/app/set-password/page";
import ShortCourseApplyPage from "../../../apps/johden-crm/app/short-courses/apply/page";
import VerifyCodePage from "../../../apps/johden-crm/app/verify-code/page";
import AlumniPage from "../../../apps/johden-crm/app/alumni/page";
import PartnershipsPage from "../../../apps/johden-crm/app/partnerships/page";
import SchoolsPage from "../../../apps/johden-crm/app/schools/page";
import ShortcoursesPage from "../../../apps/johden-crm/app/shortcourses/page";
import CustomersPage from "../../../apps/johden-crm/app/customers/page";
import DashboardPage from "../../../apps/johden-crm/app/dashboard/page";
import EngagementPage from "../../../apps/johden-crm/app/engagement/page";
import EnrolmentPage from "../../../apps/johden-crm/app/enrolment/page";
import LeadsPage from "../../../apps/johden-crm/app/leads/page";
import LoginPage from "../../../apps/johden-crm/app/login/page";
import PipelinePage from "../../../apps/johden-crm/app/pipeline/page";
import ReportsPage from "../../../apps/johden-crm/app/reports/page";
import SchoolRegistrationPage from "../../../apps/johden-crm/app/school-student-registration/page";
import SettingsPage from "../../../apps/johden-crm/app/settings/page";
import StaffPage from "../../../apps/johden-crm/app/staff/page";
import StrategyPage from "../../../apps/johden-crm/app/strategy/page";
import StrategyWeeklyReportsPage from "../../../apps/johden-crm/app/strategy/weekly-reports/page";
import StudentSourceSurveyPage from "../../../apps/johden-crm/app/student-source-survey/page";
import StudentSourcesPage from "../../../apps/johden-crm/app/student-sources/page";
import StudentSourcesUploadPage from "../../../apps/johden-crm/app/student-sources/upload/page";
import TasksPage from "../../../apps/johden-crm/app/tasks/page";
import WalkInInquiryPage from "../../../apps/johden-crm/app/walk-in-inquiry/page";
import WalkInsPage from "../../../apps/johden-crm/app/walk-ins/page";
import WhatsAppPage from "../../../apps/johden-crm/app/whatsapp/page";

const pages: Record<string, ComponentType> = {
  "": LoginPage,
  login: LoginPage,
  "forgot-password": ForgotPasswordPage,
  "reset-password": ResetPasswordPage,
  "set-password": SetPasswordPage,
  "verify-code": VerifyCodePage,
  "lead-capture": LeadCapturePage,
  "alumni-update": AlumniUpdatePage,
  "short-courses/apply": ShortCourseApplyPage,
  dashboard: DashboardPage,
  advanced: AdvancedPage,
  alumni: AlumniPage,
  partnerships: PartnershipsPage,
  schools: SchoolsPage,
  shortcourses: ShortcoursesPage,
  "short-courses": ShortcoursesPage,
  leads: LeadsPage,
  customers: CustomersPage,
  pipeline: PipelinePage,
  tasks: TasksPage,
  engagement: EngagementPage,
  "call-centre": CallCentrePage,
  enrolment: EnrolmentPage,
  reports: ReportsPage,
  "school-student-registration": SchoolRegistrationPage,
  settings: SettingsPage,
  staff: StaffPage,
  strategy: StrategyPage,
  "strategy/weekly-reports": StrategyWeeklyReportsPage,
  "student-source-survey": StudentSourceSurveyPage,
  "student-sources": StudentSourcesPage,
  "student-sources/upload": StudentSourcesUploadPage,
  "walk-in-inquiry": WalkInInquiryPage,
  "walk-ins": WalkInsPage,
  whatsapp: WhatsAppPage,
};

export default async function JohdenCrmRoute({ params }: { params: Promise<{ slug?: string[] }> }) {
  const { slug = [] } = await params;
  const Page = pages[slug.join("/")];
  if (!Page) notFound();
  return <Page />;
}
