export type AutomationTriggerType =
  | "contact.subscribed"
  | "contact.added_to_list"
  | "tag.added"
  | "signup_form.submitted"
  | "custom_field.updated"
  | "date_based"
  | "manual"
  | "integration.event";

export type AutomationActionKind =
  | "send_email"
  | "wait"
  | "add_tag"
  | "remove_tag"
  | "add_to_list"
  | "remove_from_list"
  | "update_field"
  | "end";

export type AutomationConditionKind =
  | "contact_field"
  | "tag"
  | "list_membership"
  | "email_opened"
  | "link_clicked"
  | "engagement"
  | "date"
  | "custom_field";

export type WorkflowNodeType = "trigger" | "action" | "condition" | "wait" | "end";

export type WorkflowPosition = { x: number; y: number };

export type WorkflowNodeBase = {
  id: string;
  type: WorkflowNodeType;
  label: string;
  position: WorkflowPosition;
};

export type TriggerNode = WorkflowNodeBase & {
  type: "trigger";
  kind: AutomationTriggerType;
  config: Record<string, unknown>;
};

export type ActionNode = WorkflowNodeBase & {
  type: "action";
  kind: AutomationActionKind;
  config: Record<string, unknown>;
};

export type ConditionNode = WorkflowNodeBase & {
  type: "condition";
  kind: AutomationConditionKind;
  config: Record<string, unknown>;
};

export type WaitNode = WorkflowNodeBase & {
  type: "wait";
  kind: "wait";
  config: {
    durationMs?: number;
    durationHours?: number;
    durationDays?: number;
    untilTime?: string;
  };
};

export type EndNode = WorkflowNodeBase & {
  type: "end";
  kind: "end";
  config?: Record<string, unknown>;
};

export type WorkflowNode = TriggerNode | ActionNode | ConditionNode | WaitNode | EndNode;

export type WorkflowEdge = {
  id: string;
  source: string;
  target: string;
  sourceHandle?: "default" | "yes" | "no";
  label?: string;
};

export type WorkflowSettings = {
  timezone: string;
  allowReentry: boolean;
  exitOnUnsubscribe: boolean;
  maxStepsPerRun: number;
};

export type WorkflowDocument = {
  version: 1;
  settings: WorkflowSettings;
  nodes: WorkflowNode[];
  edges: WorkflowEdge[];
};

export const DEFAULT_WORKFLOW_SETTINGS: WorkflowSettings = {
  timezone: "UTC",
  allowReentry: false,
  exitOnUnsubscribe: true,
  maxStepsPerRun: 100,
};

export const TRIGGER_LABELS: Record<AutomationTriggerType, string> = {
  "contact.subscribed": "Contact subscribes",
  "contact.added_to_list": "Contact added to list",
  "tag.added": "Tag added",
  "signup_form.submitted": "Signup form submitted",
  "custom_field.updated": "Custom field updated",
  date_based: "Date-based trigger",
  manual: "Manual enrollment",
  "integration.event": "Integration event",
};

export const ACTION_LABELS: Record<AutomationActionKind, string> = {
  send_email: "Send email",
  wait: "Wait / delay",
  add_tag: "Add tag",
  remove_tag: "Remove tag",
  add_to_list: "Add to list",
  remove_from_list: "Remove from list",
  update_field: "Update contact field",
  end: "End workflow",
};

export const CONDITION_LABELS: Record<AutomationConditionKind, string> = {
  contact_field: "Contact field",
  tag: "Has tag",
  list_membership: "List membership",
  email_opened: "Email opened",
  link_clicked: "Link clicked",
  engagement: "Engagement",
  date: "Date",
  custom_field: "Custom field",
};
