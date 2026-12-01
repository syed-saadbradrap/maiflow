import { nanoid } from "nanoid";
import type { WorkflowDocument } from "@/lib/automations/types";
import { DEFAULT_WORKFLOW_SETTINGS, TRIGGER_LABELS } from "@/lib/automations/types";

export type AutomationStarter = {
  key: string;
  name: string;
  description: string;
  category: string;
  document: WorkflowDocument;
};

function ids() {
  return {
    trigger: nanoid(8),
    a: nanoid(8),
    b: nanoid(8),
    c: nanoid(8),
    d: nanoid(8),
    end: nanoid(8),
  };
}

export function getAutomationStarters(): AutomationStarter[] {
  const welcome = ids();
  const onboarding = ids();
  const nurture = ids();
  const reengage = ids();
  const birthday = ids();
  const followup = ids();
  const purchase = ids();
  const drip = ids();

  return [
    {
      key: "welcome",
      name: "Welcome sequence",
      description: "Send a welcome email when a contact subscribes.",
      category: "onboarding",
      document: {
        version: 1,
        settings: { ...DEFAULT_WORKFLOW_SETTINGS },
        nodes: [
          {
            id: welcome.trigger,
            type: "trigger",
            kind: "contact.subscribed",
            label: TRIGGER_LABELS["contact.subscribed"],
            position: { x: 60, y: 140 },
            config: {},
          },
          {
            id: welcome.a,
            type: "action",
            kind: "send_email",
            label: "Send welcome email",
            position: { x: 320, y: 140 },
            config: {
              subject: "Welcome, {{first_name|there}}!",
              htmlContent:
                "<p>Hi {{first_name|there}},</p><p>Thanks for joining us. We're glad you're here.</p>",
            },
          },
          {
            id: welcome.end,
            type: "end",
            kind: "end",
            label: "End",
            position: { x: 580, y: 140 },
            config: {},
          },
        ],
        edges: [
          { id: nanoid(8), source: welcome.trigger, target: welcome.a, sourceHandle: "default" },
          { id: nanoid(8), source: welcome.a, target: welcome.end, sourceHandle: "default" },
        ],
      },
    },
    {
      key: "onboarding",
      name: "New subscriber onboarding",
      description: "Tag new subscribers, wait, then send a tips email.",
      category: "onboarding",
      document: {
        version: 1,
        settings: { ...DEFAULT_WORKFLOW_SETTINGS },
        nodes: [
          {
            id: onboarding.trigger,
            type: "trigger",
            kind: "contact.subscribed",
            label: TRIGGER_LABELS["contact.subscribed"],
            position: { x: 40, y: 120 },
            config: {},
          },
          {
            id: onboarding.a,
            type: "action",
            kind: "add_tag",
            label: "Add onboarding tag",
            position: { x: 260, y: 120 },
            config: { tagName: "onboarding" },
          },
          {
            id: onboarding.b,
            type: "wait",
            kind: "wait",
            label: "Wait 2 days",
            position: { x: 480, y: 120 },
            config: { durationDays: 2 },
          },
          {
            id: onboarding.c,
            type: "action",
            kind: "send_email",
            label: "Send tips email",
            position: { x: 700, y: 120 },
            config: {
              subject: "Getting started tips",
              htmlContent: "<p>Here are a few tips to get the most out of MailFlow.</p>",
            },
          },
          {
            id: onboarding.end,
            type: "end",
            kind: "end",
            label: "End",
            position: { x: 920, y: 120 },
            config: {},
          },
        ],
        edges: [
          { id: nanoid(8), source: onboarding.trigger, target: onboarding.a, sourceHandle: "default" },
          { id: nanoid(8), source: onboarding.a, target: onboarding.b, sourceHandle: "default" },
          { id: nanoid(8), source: onboarding.b, target: onboarding.c, sourceHandle: "default" },
          { id: nanoid(8), source: onboarding.c, target: onboarding.end, sourceHandle: "default" },
        ],
      },
    },
    {
      key: "nurture",
      name: "Lead nurture",
      description: "Nurture leads added to a list with a delayed follow-up.",
      category: "nurture",
      document: {
        version: 1,
        settings: { ...DEFAULT_WORKFLOW_SETTINGS },
        nodes: [
          {
            id: nurture.trigger,
            type: "trigger",
            kind: "contact.added_to_list",
            label: TRIGGER_LABELS["contact.added_to_list"],
            position: { x: 40, y: 140 },
            config: {},
          },
          {
            id: nurture.a,
            type: "action",
            kind: "send_email",
            label: "Intro email",
            position: { x: 280, y: 140 },
            config: {
              subject: "A helpful resource for you",
              htmlContent: "<p>Thanks for your interest. Here's a resource to help you evaluate next steps.</p>",
            },
          },
          {
            id: nurture.b,
            type: "wait",
            kind: "wait",
            label: "Wait 3 days",
            position: { x: 520, y: 140 },
            config: { durationDays: 3 },
          },
          {
            id: nurture.c,
            type: "action",
            kind: "send_email",
            label: "Follow-up email",
            position: { x: 760, y: 140 },
            config: {
              subject: "Still exploring?",
              htmlContent: "<p>Just checking in — happy to answer questions.</p>",
            },
          },
          {
            id: nurture.end,
            type: "end",
            kind: "end",
            label: "End",
            position: { x: 1000, y: 140 },
            config: {},
          },
        ],
        edges: [
          { id: nanoid(8), source: nurture.trigger, target: nurture.a, sourceHandle: "default" },
          { id: nanoid(8), source: nurture.a, target: nurture.b, sourceHandle: "default" },
          { id: nanoid(8), source: nurture.b, target: nurture.c, sourceHandle: "default" },
          { id: nanoid(8), source: nurture.c, target: nurture.end, sourceHandle: "default" },
        ],
      },
    },
    {
      key: "reengagement",
      name: "Re-engagement",
      description: "Branch contacts by engagement and send a win-back email.",
      category: "retention",
      document: {
        version: 1,
        settings: { ...DEFAULT_WORKFLOW_SETTINGS },
        nodes: [
          {
            id: reengage.trigger,
            type: "trigger",
            kind: "tag.added",
            label: TRIGGER_LABELS["tag.added"],
            position: { x: 40, y: 180 },
            config: { tagName: "inactive" },
          },
          {
            id: reengage.a,
            type: "condition",
            kind: "engagement",
            label: "Opened recently?",
            position: { x: 300, y: 180 },
            config: { days: 30, minOpens: 1 },
          },
          {
            id: reengage.b,
            type: "action",
            kind: "send_email",
            label: "Win-back email",
            position: { x: 560, y: 80 },
            config: {
              subject: "We miss you",
              htmlContent: "<p>It's been a while — here's what's new.</p>",
            },
          },
          {
            id: reengage.end,
            type: "end",
            kind: "end",
            label: "End",
            position: { x: 560, y: 280 },
            config: {},
          },
        ],
        edges: [
          { id: nanoid(8), source: reengage.trigger, target: reengage.a, sourceHandle: "default" },
          { id: nanoid(8), source: reengage.a, target: reengage.end, sourceHandle: "yes", label: "Yes" },
          { id: nanoid(8), source: reengage.a, target: reengage.b, sourceHandle: "no", label: "No" },
          { id: nanoid(8), source: reengage.b, target: reengage.end, sourceHandle: "default" },
        ],
      },
    },
    {
      key: "birthday",
      name: "Birthday",
      description: "Date-based birthday greeting.",
      category: "lifecycle",
      document: {
        version: 1,
        settings: { ...DEFAULT_WORKFLOW_SETTINGS },
        nodes: [
          {
            id: birthday.trigger,
            type: "trigger",
            kind: "date_based",
            label: TRIGGER_LABELS.date_based,
            position: { x: 60, y: 140 },
            config: { field: "birthday", offsetDays: 0 },
          },
          {
            id: birthday.a,
            type: "action",
            kind: "send_email",
            label: "Birthday email",
            position: { x: 320, y: 140 },
            config: {
              subject: "Happy birthday, {{first_name|friend}}!",
              htmlContent: "<p>Wishing you a wonderful birthday from all of us.</p>",
            },
          },
          {
            id: birthday.end,
            type: "end",
            kind: "end",
            label: "End",
            position: { x: 580, y: 140 },
            config: {},
          },
        ],
        edges: [
          { id: nanoid(8), source: birthday.trigger, target: birthday.a, sourceHandle: "default" },
          { id: nanoid(8), source: birthday.a, target: birthday.end, sourceHandle: "default" },
        ],
      },
    },
    {
      key: "followup",
      name: "Customer follow-up",
      description: "Manual enrollment follow-up after a conversation.",
      category: "support",
      document: {
        version: 1,
        settings: { ...DEFAULT_WORKFLOW_SETTINGS },
        nodes: [
          {
            id: followup.trigger,
            type: "trigger",
            kind: "manual",
            label: TRIGGER_LABELS.manual,
            position: { x: 60, y: 140 },
            config: {},
          },
          {
            id: followup.a,
            type: "wait",
            kind: "wait",
            label: "Wait 1 day",
            position: { x: 300, y: 140 },
            config: { durationDays: 1 },
          },
          {
            id: followup.b,
            type: "action",
            kind: "send_email",
            label: "Follow-up email",
            position: { x: 540, y: 140 },
            config: {
              subject: "Following up",
              htmlContent: "<p>Just following up to see if you still need help.</p>",
            },
          },
          {
            id: followup.end,
            type: "end",
            kind: "end",
            label: "End",
            position: { x: 780, y: 140 },
            config: {},
          },
        ],
        edges: [
          { id: nanoid(8), source: followup.trigger, target: followup.a, sourceHandle: "default" },
          { id: nanoid(8), source: followup.a, target: followup.b, sourceHandle: "default" },
          { id: nanoid(8), source: followup.b, target: followup.end, sourceHandle: "default" },
        ],
      },
    },
    {
      key: "post-purchase",
      name: "Post-purchase",
      description: "Thank-you + tips after an integration purchase event.",
      category: "commerce",
      document: {
        version: 1,
        settings: { ...DEFAULT_WORKFLOW_SETTINGS },
        nodes: [
          {
            id: purchase.trigger,
            type: "trigger",
            kind: "integration.event",
            label: TRIGGER_LABELS["integration.event"],
            position: { x: 40, y: 140 },
            config: { eventName: "order.completed" },
          },
          {
            id: purchase.a,
            type: "action",
            kind: "send_email",
            label: "Thank you email",
            position: { x: 300, y: 140 },
            config: {
              subject: "Thanks for your purchase",
              htmlContent: "<p>Your order is confirmed. Here are next steps.</p>",
            },
          },
          {
            id: purchase.b,
            type: "wait",
            kind: "wait",
            label: "Wait 5 days",
            position: { x: 560, y: 140 },
            config: { durationDays: 5 },
          },
          {
            id: purchase.c,
            type: "action",
            kind: "send_email",
            label: "Tips email",
            position: { x: 820, y: 140 },
            config: {
              subject: "Tips for getting more value",
              htmlContent: "<p>A few tips to get the most from your purchase.</p>",
            },
          },
          {
            id: purchase.end,
            type: "end",
            kind: "end",
            label: "End",
            position: { x: 1080, y: 140 },
            config: {},
          },
        ],
        edges: [
          { id: nanoid(8), source: purchase.trigger, target: purchase.a, sourceHandle: "default" },
          { id: nanoid(8), source: purchase.a, target: purchase.b, sourceHandle: "default" },
          { id: nanoid(8), source: purchase.b, target: purchase.c, sourceHandle: "default" },
          { id: nanoid(8), source: purchase.c, target: purchase.end, sourceHandle: "default" },
        ],
      },
    },
    {
      key: "educational-drip",
      name: "Educational drip sequence",
      description: "Three-email educational drip with delays.",
      category: "education",
      document: {
        version: 1,
        settings: { ...DEFAULT_WORKFLOW_SETTINGS },
        nodes: [
          {
            id: drip.trigger,
            type: "trigger",
            kind: "contact.subscribed",
            label: TRIGGER_LABELS["contact.subscribed"],
            position: { x: 20, y: 140 },
            config: {},
          },
          {
            id: drip.a,
            type: "action",
            kind: "send_email",
            label: "Lesson 1",
            position: { x: 240, y: 140 },
            config: {
              subject: "Lesson 1: Foundations",
              htmlContent: "<p>Lesson 1 content goes here.</p>",
            },
          },
          {
            id: drip.b,
            type: "wait",
            kind: "wait",
            label: "Wait 2 days",
            position: { x: 460, y: 140 },
            config: { durationDays: 2 },
          },
          {
            id: drip.c,
            type: "action",
            kind: "send_email",
            label: "Lesson 2",
            position: { x: 680, y: 140 },
            config: {
              subject: "Lesson 2: Going deeper",
              htmlContent: "<p>Lesson 2 content goes here.</p>",
            },
          },
          {
            id: drip.d,
            type: "wait",
            kind: "wait",
            label: "Wait 2 days",
            position: { x: 900, y: 140 },
            config: { durationDays: 2 },
          },
          {
            id: drip.end,
            type: "end",
            kind: "end",
            label: "End",
            position: { x: 1120, y: 40 },
            config: {},
          },
          {
            id: `${drip.end}-lesson3`,
            type: "action",
            kind: "send_email",
            label: "Lesson 3",
            position: { x: 1120, y: 140 },
            config: {
              subject: "Lesson 3: Mastery",
              htmlContent: "<p>Lesson 3 content goes here.</p>",
            },
          },
        ],
        edges: [
          { id: nanoid(8), source: drip.trigger, target: drip.a, sourceHandle: "default" },
          { id: nanoid(8), source: drip.a, target: drip.b, sourceHandle: "default" },
          { id: nanoid(8), source: drip.b, target: drip.c, sourceHandle: "default" },
          { id: nanoid(8), source: drip.c, target: drip.d, sourceHandle: "default" },
          { id: nanoid(8), source: drip.d, target: `${drip.end}-lesson3`, sourceHandle: "default" },
          { id: nanoid(8), source: `${drip.end}-lesson3`, target: drip.end, sourceHandle: "default" },
        ],
      },
    },
  ];
}
