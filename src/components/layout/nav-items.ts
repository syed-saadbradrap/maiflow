import {
  LayoutDashboard,
  Megaphone,
  Workflow,
  Users,
  Contact,
  List,
  Tags,
  PieChart,
  FormInput,
  PanelTop,
  Mail,
  BarChart3,
  Plug,
  Settings,
  CreditCard,
  KeyRound,
  Webhook,
  UserPlus,
  ScrollText,
  Store,
  type LucideIcon,
} from "lucide-react";

export type NavItem = {
  title: string;
  href: string;
  icon: LucideIcon;
  disabled?: boolean;
  group?: string;
};

export const navItems: NavItem[] = [
  { title: "Dashboard", href: "/dashboard", icon: LayoutDashboard, group: "Overview" },
  { title: "Campaigns", href: "/campaigns", icon: Megaphone, group: "Engage" },
  { title: "Automations", href: "/automations", icon: Workflow, group: "Engage" },
  { title: "Audience", href: "/audience", icon: Users, group: "Audience" },
  { title: "Contacts", href: "/contacts", icon: Contact, group: "Audience" },
  { title: "Lists", href: "/lists", icon: List, group: "Audience" },
  { title: "Tags", href: "/tags", icon: Tags, group: "Audience" },
  { title: "Segments", href: "/segments", icon: PieChart, group: "Audience" },
  { title: "Signup Forms", href: "/signup-forms", icon: FormInput, group: "Capture" },
  { title: "Landing Pages", href: "/landing-pages", icon: PanelTop, group: "Capture" },
  { title: "Email Templates", href: "/email-templates", icon: Mail, group: "Capture" },
  { title: "Reports", href: "/reports", icon: BarChart3, group: "Insights" },
  { title: "Integrations", href: "/integrations", icon: Plug, group: "Insights" },
  { title: "Team", href: "/settings/team", icon: UserPlus, group: "Account" },
  { title: "Audit log", href: "/settings/audit", icon: ScrollText, group: "Account" },
  { title: "Billing", href: "/settings/billing", icon: CreditCard, group: "Account" },
  { title: "API Keys", href: "/settings/api", icon: KeyRound, group: "Account" },
  { title: "Webhooks", href: "/settings/webhooks", icon: Webhook, group: "Account" },
  { title: "Brands", href: "/settings/brands", icon: Store, group: "Account" },
  { title: "Settings", href: "/settings", icon: Settings, group: "Account" },
];
