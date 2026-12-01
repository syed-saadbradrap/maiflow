import { nanoid } from "nanoid";
import type {
  AutomationActionKind,
  AutomationConditionKind,
  AutomationTriggerType,
  WorkflowDocument,
  WorkflowEdge,
  WorkflowNode,
  WorkflowSettings,
} from "@/lib/automations/types";
import {
  ACTION_LABELS,
  CONDITION_LABELS,
  DEFAULT_WORKFLOW_SETTINGS,
  TRIGGER_LABELS,
} from "@/lib/automations/types";

export function createEmptyWorkflow(
  trigger: AutomationTriggerType = "manual",
  settings?: Partial<WorkflowSettings>,
): WorkflowDocument {
  const triggerNode: WorkflowNode = {
    id: nanoid(10),
    type: "trigger",
    kind: trigger,
    label: TRIGGER_LABELS[trigger],
    position: { x: 80, y: 120 },
    config: {},
  };
  const endNode: WorkflowNode = {
    id: nanoid(10),
    type: "end",
    kind: "end",
    label: "End",
    position: { x: 520, y: 120 },
    config: {},
  };

  return {
    version: 1,
    settings: { ...DEFAULT_WORKFLOW_SETTINGS, ...settings },
    nodes: [triggerNode, endNode],
    edges: [
      {
        id: nanoid(10),
        source: triggerNode.id,
        target: endNode.id,
        sourceHandle: "default",
      },
    ],
  };
}

export function createActionNode(
  kind: AutomationActionKind,
  position = { x: 300, y: 120 },
): WorkflowNode {
  if (kind === "wait") {
    return {
      id: nanoid(10),
      type: "wait",
      kind: "wait",
      label: ACTION_LABELS.wait,
      position,
      config: { durationHours: 24 },
    };
  }
  if (kind === "end") {
    return {
      id: nanoid(10),
      type: "end",
      kind: "end",
      label: ACTION_LABELS.end,
      position,
      config: {},
    };
  }
  return {
    id: nanoid(10),
    type: "action",
    kind,
    label: ACTION_LABELS[kind],
    position,
    config: {},
  };
}

export function createConditionNode(
  kind: AutomationConditionKind,
  position = { x: 300, y: 220 },
): WorkflowNode {
  return {
    id: nanoid(10),
    type: "condition",
    kind,
    label: CONDITION_LABELS[kind],
    position,
    config: {},
  };
}

export function isWorkflowDocument(value: unknown): value is WorkflowDocument {
  if (!value || typeof value !== "object") return false;
  const doc = value as WorkflowDocument;
  return (
    doc.version === 1 &&
    Array.isArray(doc.nodes) &&
    Array.isArray(doc.edges) &&
    typeof doc.settings === "object"
  );
}

export function getTriggerNode(doc: WorkflowDocument) {
  return doc.nodes.find((node) => node.type === "trigger") ?? null;
}

export function getOutgoingEdges(doc: WorkflowDocument, nodeId: string, handle?: string) {
  return doc.edges.filter((edge) => {
    if (edge.source !== nodeId) return false;
    if (!handle) return true;
    return (edge.sourceHandle ?? "default") === handle;
  });
}

export function getNode(doc: WorkflowDocument, nodeId: string) {
  return doc.nodes.find((node) => node.id === nodeId) ?? null;
}

export function validateWorkflow(doc: WorkflowDocument): string[] {
  const errors: string[] = [];
  const trigger = getTriggerNode(doc);
  if (!trigger) errors.push("Workflow requires a trigger node");
  if (!doc.nodes.some((node) => node.type === "end" || node.kind === "end")) {
    errors.push("Workflow should include an end node");
  }
  for (const edge of doc.edges) {
    if (!doc.nodes.some((n) => n.id === edge.source) || !doc.nodes.some((n) => n.id === edge.target)) {
      errors.push(`Edge ${edge.id} references a missing node`);
    }
  }
  // Detect simple self-loops
  for (const edge of doc.edges) {
    if (edge.source === edge.target) errors.push("Self-loop edges are not allowed");
  }
  return errors;
}

export function cloneWorkflow(doc: WorkflowDocument): WorkflowDocument {
  return structuredClone(doc);
}

export function upsertEdge(
  edges: WorkflowEdge[],
  edge: Omit<WorkflowEdge, "id"> & { id?: string },
): WorkflowEdge[] {
  const next = edges.filter(
    (item) =>
      !(
        item.source === edge.source &&
        (item.sourceHandle ?? "default") === (edge.sourceHandle ?? "default")
      ),
  );
  next.push({
    id: edge.id ?? nanoid(10),
    source: edge.source,
    target: edge.target,
    sourceHandle: edge.sourceHandle ?? "default",
    label: edge.label,
  });
  return next;
}
