"use client";

import { useCallback, useEffect, useMemo, useState, useTransition } from "react";
import Link from "next/link";
import {
  ReactFlow,
  Background,
  Controls,
  MiniMap,
  addEdge,
  useEdgesState,
  useNodesState,
  Handle,
  Position,
  type Connection,
  type Node,
  type Edge,
  type NodeProps,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  ACTION_LABELS,
  CONDITION_LABELS,
  TRIGGER_LABELS,
  type AutomationActionKind,
  type AutomationConditionKind,
  type AutomationTriggerType,
  type WorkflowDocument,
  type WorkflowNode,
} from "@/lib/automations/types";
import {
  createActionNode,
  createConditionNode,
  isWorkflowDocument,
} from "@/lib/automations/document";
import {
  activateAutomationAction,
  pauseAutomationAction,
  resumeAutomationAction,
  stopAutomationAction,
  updateAutomationAction,
} from "@/server/actions/automations";

type BuilderProps = {
  automationId: string;
  name: string;
  description: string | null;
  status: string;
  initialWorkflow: unknown;
  timezone: string;
  allowReentry: boolean;
  exitOnUnsubscribe: boolean;
};

type FlowNodeData = {
  workflowNode: WorkflowNode;
  selected?: boolean;
};

function WorkflowNodeView({ data, selected }: NodeProps) {
  const node = (data as FlowNodeData).workflowNode;
  const color =
    node.type === "trigger"
      ? "border-emerald-500 bg-emerald-50"
      : node.type === "condition"
        ? "border-amber-500 bg-amber-50"
        : node.type === "wait"
          ? "border-sky-500 bg-sky-50"
          : node.type === "end"
            ? "border-slate-400 bg-slate-50"
            : "border-indigo-500 bg-indigo-50";

  return (
    <div
      className={`min-w-[180px] rounded-lg border-2 px-3 py-2 shadow-sm ${color} ${
        selected ? "ring-2 ring-emerald-300" : ""
      }`}
    >
      {node.type !== "trigger" ? (
        <Handle type="target" position={Position.Left} className="!bg-slate-500" />
      ) : null}
      <div className="text-[10px] uppercase tracking-wide text-slate-500">{node.type}</div>
      <div className="text-sm font-semibold text-slate-900">{node.label}</div>
      <div className="text-[11px] text-slate-500">{node.kind}</div>
      {node.type === "condition" ? (
        <>
          <Handle
            type="source"
            id="yes"
            position={Position.Right}
            style={{ top: "35%" }}
            className="!bg-emerald-600"
          />
          <Handle
            type="source"
            id="no"
            position={Position.Right}
            style={{ top: "70%" }}
            className="!bg-red-500"
          />
        </>
      ) : node.type !== "end" ? (
        <Handle type="source" id="default" position={Position.Right} className="!bg-slate-500" />
      ) : null}
    </div>
  );
}

const nodeTypes = { workflow: WorkflowNodeView };

function toFlow(doc: WorkflowDocument): { nodes: Node[]; edges: Edge[] } {
  return {
    nodes: doc.nodes.map((node) => ({
      id: node.id,
      type: "workflow",
      position: node.position,
      data: { workflowNode: node },
    })),
    edges: doc.edges.map((edge) => ({
      id: edge.id,
      source: edge.source,
      target: edge.target,
      sourceHandle: edge.sourceHandle ?? "default",
      label: edge.label,
      animated: true,
    })),
  };
}

function fromFlow(
  nodes: Node[],
  edges: Edge[],
  settings: WorkflowDocument["settings"],
): WorkflowDocument {
  return {
    version: 1,
    settings,
    nodes: nodes.map((node) => {
      const workflowNode = (node.data as FlowNodeData).workflowNode;
      return {
        ...workflowNode,
        position: node.position,
      };
    }),
    edges: edges.map((edge) => ({
      id: edge.id,
      source: edge.source,
      target: edge.target,
      sourceHandle: (edge.sourceHandle as "default" | "yes" | "no" | undefined) ?? "default",
      label: typeof edge.label === "string" ? edge.label : undefined,
    })),
  };
}

export function WorkflowBuilder(props: BuilderProps) {
  const initial = isWorkflowDocument(props.initialWorkflow)
    ? props.initialWorkflow
    : ({
        version: 1,
        settings: {
          timezone: props.timezone,
          allowReentry: props.allowReentry,
          exitOnUnsubscribe: props.exitOnUnsubscribe,
          maxStepsPerRun: 100,
        },
        nodes: [],
        edges: [],
      } satisfies WorkflowDocument);

  const initialFlow = useMemo(() => toFlow(initial), [initial]);
  const [nodes, setNodes, onNodesChange] = useNodesState(initialFlow.nodes);
  const [edges, setEdges, onEdgesChange] = useEdgesState(initialFlow.edges);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [name, setName] = useState(props.name);
  const [description, setDescription] = useState(props.description ?? "");
  const [settings, setSettings] = useState(initial.settings);
  const [pending, startTransition] = useTransition();

  const selected = nodes.find((node) => node.id === selectedId);
  const selectedWorkflow = selected
    ? ((selected.data as FlowNodeData).workflowNode as WorkflowNode)
    : null;

  const onConnect = useCallback(
    (connection: Connection) => {
      setEdges((items) =>
        addEdge(
          {
            ...connection,
            animated: true,
            label:
              connection.sourceHandle === "yes"
                ? "Yes"
                : connection.sourceHandle === "no"
                  ? "No"
                  : undefined,
          },
          items,
        ),
      );
    },
    [setEdges],
  );

  function addAction(kind: AutomationActionKind) {
    const node = createActionNode(kind, {
      x: 200 + nodes.length * 30,
      y: 120 + nodes.length * 20,
    });
    setNodes((items) => [
      ...items,
      {
        id: node.id,
        type: "workflow",
        position: node.position,
        data: { workflowNode: node },
      },
    ]);
    setSelectedId(node.id);
  }

  function addCondition(kind: AutomationConditionKind) {
    const node = createConditionNode(kind, {
      x: 220 + nodes.length * 30,
      y: 220 + nodes.length * 20,
    });
    setNodes((items) => [
      ...items,
      {
        id: node.id,
        type: "workflow",
        position: node.position,
        data: { workflowNode: node },
      },
    ]);
    setSelectedId(node.id);
  }

  function updateSelected(patch: Partial<WorkflowNode> | ((node: WorkflowNode) => WorkflowNode)) {
    if (!selectedId) return;
    setNodes((items) =>
      items.map((item) => {
        if (item.id !== selectedId) return item;
        const current = (item.data as FlowNodeData).workflowNode;
        const next = typeof patch === "function" ? patch(current) : ({ ...current, ...patch } as WorkflowNode);
        return { ...item, data: { workflowNode: next } };
      }),
    );
  }

  function removeSelected() {
    if (!selectedId) return;
    const node = nodes.find((item) => item.id === selectedId);
    const workflowNode = node ? (node.data as FlowNodeData).workflowNode : null;
    if (workflowNode?.type === "trigger") {
      toast.error("Trigger node cannot be deleted");
      return;
    }
    setNodes((items) => items.filter((item) => item.id !== selectedId));
    setEdges((items) =>
      items.filter((edge) => edge.source !== selectedId && edge.target !== selectedId),
    );
    setSelectedId(null);
  }

  function save(activate = false) {
    startTransition(async () => {
      const workflow = fromFlow(nodes, edges, settings);
      const result = await updateAutomationAction(props.automationId, {
        name,
        description: description || null,
        workflowJson: workflow,
        timezone: settings.timezone,
        allowReentry: settings.allowReentry,
        exitOnUnsubscribe: settings.exitOnUnsubscribe,
        maxStepsPerRun: settings.maxStepsPerRun,
        triggerType: workflow.nodes.find((n) => n.type === "trigger")?.kind,
        triggerConfig: workflow.nodes.find((n) => n.type === "trigger")?.config ?? {},
      });
      if (!result.ok) {
        toast.error(result.message ?? "Save failed");
        return;
      }
      if (activate) {
        const activated = await activateAutomationAction(props.automationId);
        if (!activated.ok) {
          toast.error(activated.message ?? "Activate failed");
          return;
        }
        toast.success("Automation saved and activated");
      } else {
        toast.success("Draft saved");
      }
    });
  }

  useEffect(() => {
    // Keep trigger label in sync if kind changes
  }, []);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" asChild>
              <Link href={`/automations/${props.automationId}`}>Back</Link>
            </Button>
            <Input
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="h-9 max-w-sm font-semibold"
            />
          </div>
          <Input
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Description"
            className="h-8 max-w-xl text-sm"
          />
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" disabled={pending} onClick={() => save(false)}>
            Save draft
          </Button>
          <Button disabled={pending} onClick={() => save(true)}>
            Save &amp; activate
          </Button>
          {props.status === "active" ? (
            <Button
              variant="outline"
              disabled={pending}
              onClick={() =>
                startTransition(async () => {
                  const result = await pauseAutomationAction(props.automationId);
                  if (!result.ok) toast.error(result.message ?? "Pause failed");
                  else toast.success("Paused");
                })
              }
            >
              Pause
            </Button>
          ) : null}
          {props.status === "paused" ? (
            <Button
              variant="outline"
              disabled={pending}
              onClick={() =>
                startTransition(async () => {
                  const result = await resumeAutomationAction(props.automationId);
                  if (!result.ok) toast.error(result.message ?? "Resume failed");
                  else toast.success("Resumed");
                })
              }
            >
              Resume
            </Button>
          ) : null}
          {["active", "paused", "draft"].includes(props.status) ? (
            <Button
              variant="outline"
              disabled={pending}
              onClick={() =>
                startTransition(async () => {
                  const result = await stopAutomationAction(props.automationId);
                  if (!result.ok) toast.error(result.message ?? "Stop failed");
                  else toast.success("Stopped");
                })
              }
            >
              Stop
            </Button>
          ) : null}
        </div>
      </div>

      <div className="grid gap-4 xl:grid-cols-[220px_minmax(0,1fr)_280px]">
        <aside className="space-y-4 rounded-xl border border-slate-200 bg-white p-3">
          <div>
            <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-500">Actions</h2>
            <div className="mt-2 space-y-1">
              {(Object.keys(ACTION_LABELS) as AutomationActionKind[])
                .filter((kind) => kind !== "end")
                .map((kind) => (
                  <button
                    key={kind}
                    type="button"
                    className="block w-full rounded-md border border-slate-200 px-2 py-1.5 text-left text-sm hover:bg-slate-50"
                    onClick={() => addAction(kind)}
                  >
                    {ACTION_LABELS[kind]}
                  </button>
                ))}
            </div>
          </div>
          <div>
            <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Conditions
            </h2>
            <div className="mt-2 space-y-1">
              {(Object.keys(CONDITION_LABELS) as AutomationConditionKind[]).map((kind) => (
                <button
                  key={kind}
                  type="button"
                  className="block w-full rounded-md border border-slate-200 px-2 py-1.5 text-left text-sm hover:bg-slate-50"
                  onClick={() => addCondition(kind)}
                >
                  {CONDITION_LABELS[kind]}
                </button>
              ))}
            </div>
          </div>
        </aside>

        <div className="h-[640px] overflow-hidden rounded-xl border border-slate-200 bg-slate-50">
          <ReactFlow
            nodes={nodes}
            edges={edges}
            onNodesChange={onNodesChange}
            onEdgesChange={onEdgesChange}
            onConnect={onConnect}
            nodeTypes={nodeTypes}
            fitView
            onSelectionChange={({ nodes: selectedNodes }) => {
              setSelectedId(selectedNodes[0]?.id ?? null);
            }}
          >
            <Background />
            <Controls />
            <MiniMap />
          </ReactFlow>
        </div>

        <aside className="space-y-4 rounded-xl border border-slate-200 bg-white p-3">
          <div className="space-y-2">
            <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Workflow settings
            </h2>
            <div className="space-y-1.5">
              <Label>Timezone</Label>
              <Input
                value={settings.timezone}
                onChange={(e) => setSettings((s) => ({ ...s, timezone: e.target.value }))}
              />
            </div>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={settings.allowReentry}
                onChange={(e) => setSettings((s) => ({ ...s, allowReentry: e.target.checked }))}
              />
              Allow re-entry
            </label>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={settings.exitOnUnsubscribe}
                onChange={(e) =>
                  setSettings((s) => ({ ...s, exitOnUnsubscribe: e.target.checked }))
                }
              />
              Exit on unsubscribe
            </label>
          </div>

          {selectedWorkflow ? (
            <div className="space-y-3 border-t border-slate-100 pt-3">
              <div className="flex items-center justify-between">
                <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Node settings
                </h2>
                <Button variant="outline" size="sm" onClick={removeSelected}>
                  Delete
                </Button>
              </div>
              <div className="space-y-1.5">
                <Label>Label</Label>
                <Input
                  value={selectedWorkflow.label}
                  onChange={(e) => updateSelected({ label: e.target.value } as Partial<WorkflowNode>)}
                />
              </div>

              {selectedWorkflow.type === "trigger" ? (
                <div className="space-y-1.5">
                  <Label>Trigger</Label>
                  <Select
                    value={selectedWorkflow.kind}
                    onValueChange={(value) =>
                      updateSelected((node) =>
                        node.type === "trigger"
                          ? {
                              ...node,
                              kind: value as AutomationTriggerType,
                              label: TRIGGER_LABELS[value as AutomationTriggerType],
                            }
                          : node,
                      )
                    }
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {(Object.keys(TRIGGER_LABELS) as AutomationTriggerType[]).map((kind) => (
                        <SelectItem key={kind} value={kind}>
                          {TRIGGER_LABELS[kind]}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <ConfigFields
                    node={selectedWorkflow}
                    onChange={(config) =>
                      updateSelected((node) => ({ ...node, config: { ...node.config, ...config } }))
                    }
                  />
                </div>
              ) : null}

              {selectedWorkflow.type === "action" || selectedWorkflow.type === "wait" ? (
                <ConfigFields
                  node={selectedWorkflow}
                  onChange={(config) =>
                    updateSelected((node) => ({ ...node, config: { ...node.config, ...config } }))
                  }
                />
              ) : null}

              {selectedWorkflow.type === "condition" ? (
                <ConfigFields
                  node={selectedWorkflow}
                  onChange={(config) =>
                    updateSelected((node) => ({ ...node, config: { ...node.config, ...config } }))
                  }
                />
              ) : null}
            </div>
          ) : (
            <p className="text-sm text-slate-500">Select a node to configure it.</p>
          )}
        </aside>
      </div>
    </div>
  );
}

function ConfigFields({
  node,
  onChange,
}: {
  node: WorkflowNode;
  onChange: (config: Record<string, unknown>) => void;
}) {
  const config = (node.config ?? {}) as Record<string, unknown>;

  if (node.kind === "send_email") {
    return (
      <div className="space-y-2">
        <div className="space-y-1.5">
          <Label>Subject</Label>
          <Input
            value={String(config.subject ?? "")}
            onChange={(e) => onChange({ subject: e.target.value })}
          />
        </div>
        <div className="space-y-1.5">
          <Label>HTML content</Label>
          <Textarea
            className="min-h-[140px] font-mono text-xs"
            value={String(config.htmlContent ?? "")}
            onChange={(e) => onChange({ htmlContent: e.target.value })}
          />
        </div>
      </div>
    );
  }

  if (node.kind === "wait") {
    return (
      <div className="grid grid-cols-2 gap-2">
        <div className="space-y-1.5">
          <Label>Days</Label>
          <Input
            type="number"
            value={Number(config.durationDays ?? 0)}
            onChange={(e) => onChange({ durationDays: Number(e.target.value) })}
          />
        </div>
        <div className="space-y-1.5">
          <Label>Hours</Label>
          <Input
            type="number"
            value={Number(config.durationHours ?? 0)}
            onChange={(e) => onChange({ durationHours: Number(e.target.value) })}
          />
        </div>
      </div>
    );
  }

  if (
    node.kind === "add_tag" ||
    node.kind === "remove_tag" ||
    (node.type === "trigger" && node.kind === "tag.added")
  ) {
    return (
      <div className="space-y-1.5">
        <Label>Tag name</Label>
        <Input
          value={String(config.tagName ?? "")}
          onChange={(e) => onChange({ tagName: e.target.value })}
        />
      </div>
    );
  }

  if (
    node.kind === "add_to_list" ||
    node.kind === "remove_from_list" ||
    (node.type === "trigger" && node.kind === "contact.added_to_list") ||
    node.kind === "list_membership"
  ) {
    return (
      <div className="space-y-1.5">
        <Label>List ID</Label>
        <Input
          value={String(config.listId ?? "")}
          onChange={(e) => onChange({ listId: e.target.value })}
          placeholder="Paste list id"
        />
      </div>
    );
  }

  if (node.kind === "update_field" || node.kind === "contact_field" || node.kind === "custom_field") {
    return (
      <div className="space-y-2">
        <div className="space-y-1.5">
          <Label>Field / key</Label>
          <Input
            value={String(config.field ?? config.key ?? "")}
            onChange={(e) => onChange(node.kind === "custom_field" ? { key: e.target.value } : { field: e.target.value })}
          />
        </div>
        <div className="space-y-1.5">
          <Label>Value</Label>
          <Input
            value={String(config.value ?? "")}
            onChange={(e) => onChange({ value: e.target.value })}
          />
        </div>
      </div>
    );
  }

  if (node.kind === "integration.event") {
    return (
      <div className="space-y-1.5">
        <Label>Event name</Label>
        <Input
          value={String(config.eventName ?? "")}
          onChange={(e) => onChange({ eventName: e.target.value })}
        />
      </div>
    );
  }

  if (node.kind === "engagement") {
    return (
      <div className="grid grid-cols-2 gap-2">
        <div className="space-y-1.5">
          <Label>Days</Label>
          <Input
            type="number"
            value={Number(config.days ?? 30)}
            onChange={(e) => onChange({ days: Number(e.target.value) })}
          />
        </div>
        <div className="space-y-1.5">
          <Label>Min opens</Label>
          <Input
            type="number"
            value={Number(config.minOpens ?? 1)}
            onChange={(e) => onChange({ minOpens: Number(e.target.value) })}
          />
        </div>
      </div>
    );
  }

  return <p className="text-xs text-slate-500">No extra configuration for this node.</p>;
}
