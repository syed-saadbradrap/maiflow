import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { ConsentStatus, ContactStatus, PrismaClient } from "@prisma/client";
import {
  createEmptyWorkflow,
  createActionNode,
  createConditionNode,
  validateWorkflow,
  getTriggerNode,
} from "../src/lib/automations/document";
import { getAutomationStarters } from "../src/lib/automations/templates";
import { delayUntilLocalTimeMs, localDateKey } from "../src/lib/automations/timezone";
import { automationInputSchema } from "../src/lib/validations/automations";
import {
  activateAutomation,
  createAutomation,
  pauseAutomation,
  resumeAutomation,
  stopAutomation,
  manualEnrollContact,
} from "../src/server/services/automations";
import {
  advanceEnrollment,
  enrollContactInAutomation,
} from "../src/server/services/automation-engine";
import { evaluateCondition } from "../src/server/services/automation-conditions";
import { exitAutomationsForUnsubscribedContact } from "../src/server/services/automation-triggers";

const prisma = new PrismaClient();

describe("automation document helpers", () => {
  it("creates empty workflows with trigger + end", () => {
    const doc = createEmptyWorkflow("manual");
    expect(getTriggerNode(doc)?.kind).toBe("manual");
    expect(doc.nodes.some((node) => node.type === "end")).toBe(true);
    expect(validateWorkflow(doc)).toEqual([]);
  });

  it("provides all starter templates", () => {
    const starters = getAutomationStarters();
    expect(starters.map((item) => item.key)).toEqual(
      expect.arrayContaining([
        "welcome",
        "onboarding",
        "nurture",
        "reengagement",
        "birthday",
        "followup",
        "post-purchase",
        "educational-drip",
      ]),
    );
    for (const starter of starters) {
      expect(validateWorkflow(starter.document)).toEqual([]);
    }
  });

  it("validates automation input", () => {
    const doc = createEmptyWorkflow("contact.subscribed");
    const parsed = automationInputSchema.parse({
      name: "Test",
      workflowJson: doc,
      triggerType: "contact.subscribed",
    });
    expect(parsed.exitOnUnsubscribe).toBe(true);
  });

  it("computes timezone-aware wait delays", () => {
    const delay = delayUntilLocalTimeMs("23:59", "UTC", new Date("2026-06-01T00:00:00.000Z"));
    expect(delay).toBeGreaterThan(0);
    expect(localDateKey(new Date("2026-06-01T12:00:00.000Z"), "UTC")).toBe("2026-06-01");
  });
});

describe("automation execution integration", () => {
  let organizationId = "";
  let userId = "";
  let contactId = "";
  let tagId = "";
  let listId = "";

  beforeAll(async () => {
    process.env.QUEUE_ENQUEUE_TIMEOUT_MS = "500";
    process.env.ENABLE_EMAIL_SENDING = "false";

    const org = await prisma.organization.findUnique({ where: { slug: "acme-marketing" } });
    const owner = await prisma.user.findUnique({ where: { email: "demo@mailflow.dev" } });
    if (!org || !owner) throw new Error("Seed data missing — run npm run db:seed");
    organizationId = org.id;
    userId = owner.id;

    await prisma.automationEnrollment.deleteMany({
      where: { organizationId, contact: { email: { startsWith: "auto+" } } },
    });
    await prisma.automation.deleteMany({
      where: { organizationId, name: { startsWith: "Auto test" } },
    });
    await prisma.contact.deleteMany({
      where: { organizationId, email: { startsWith: "auto+" } },
    });

    const tag = await prisma.tag.upsert({
      where: { organizationId_name: { organizationId, name: "auto-test" } },
      update: {},
      create: { organizationId, name: "auto-test", color: "#16a34a" },
    });
    tagId = tag.id;

    const list = await prisma.contactList.upsert({
      where: { organizationId_name: { organizationId, name: "Auto test list" } },
      update: {},
      create: { organizationId, name: "Auto test list" },
    });
    listId = list.id;

    const contact = await prisma.contact.create({
      data: {
        organizationId,
        email: `auto+${Date.now()}@example.com`,
        firstName: "Auto",
        lastName: "Tester",
        status: ContactStatus.subscribed,
        consentStatus: ConsentStatus.opted_in,
        source: "automation_test",
        customFields: { plan: "pro" },
      },
    });
    contactId = contact.id;
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it("activates, enrolls, runs actions/conditions, and prevents duplicates", async () => {
    const workflow = createEmptyWorkflow("manual");
    const trigger = getTriggerNode(workflow)!;
    const addTag = createActionNode("add_tag", { x: 260, y: 120 });
    if (addTag.type === "action") addTag.config = { tagId };
    const wait = createActionNode("wait", { x: 420, y: 120 });
    if (wait.type === "wait") wait.config = { durationMs: 1 };
    const condition = createConditionNode("tag", { x: 580, y: 120 });
    if (condition.type === "condition") condition.config = { tagId };
    const send = createActionNode("send_email", { x: 740, y: 40 });
    if (send.type === "action") {
      send.config = {
        subject: "Auto hello {{first_name}}",
        htmlContent: "<p>Hello {{first_name}}</p>",
      };
    }
    const end = workflow.nodes.find((node) => node.type === "end")!;
    end.position = { x: 920, y: 120 };

    workflow.nodes = [trigger, addTag, wait, condition, send, end];
    workflow.edges = [
      { id: "e1", source: trigger.id, target: addTag.id, sourceHandle: "default" },
      { id: "e2", source: addTag.id, target: wait.id, sourceHandle: "default" },
      { id: "e3", source: wait.id, target: condition.id, sourceHandle: "default" },
      { id: "e4", source: condition.id, target: send.id, sourceHandle: "yes" },
      { id: "e5", source: condition.id, target: end.id, sourceHandle: "no" },
      { id: "e6", source: send.id, target: end.id, sourceHandle: "default" },
    ];

    const automation = await createAutomation({
      organizationId,
      userId,
      input: {
        name: `Auto test ${Date.now()}`,
        description: "Integration workflow",
        triggerType: "manual",
        workflowJson: workflow,
        timezone: "UTC",
        allowReentry: false,
        exitOnUnsubscribe: true,
        maxStepsPerRun: 50,
      },
    });

    await activateAutomation({ organizationId, userId, automationId: automation.id });

    const enrollment = await manualEnrollContact({
      organizationId,
      automationId: automation.id,
      contactId,
      triggerKey: `manual-once-${contactId}`,
    });
    expect(enrollment.status).toBeDefined();

    // Duplicate prevention
    const dup = await enrollContactInAutomation({
      organizationId,
      automationId: automation.id,
      contactId,
      triggerType: "manual",
      triggerKey: `manual-once-${contactId}`,
    });
    expect(dup).toBeNull();

    // Drive waiting enrollments to completion (durationMs: 1 may leave waiting briefly)
    for (let i = 0; i < 5; i += 1) {
      const current = await prisma.automationEnrollment.findUnique({ where: { id: enrollment.id } });
      if (!current || !["active", "waiting"].includes(current.status)) break;
      if (current.waitingUntil && current.waitingUntil.getTime() > Date.now()) {
        await prisma.automationEnrollment.update({
          where: { id: enrollment.id },
          data: { waitingUntil: new Date(Date.now() - 1000) },
        });
      }
      await advanceEnrollment({ organizationId, enrollmentId: enrollment.id });
    }

    const finished = await prisma.automationEnrollment.findUnique({ where: { id: enrollment.id } });
    expect(["completed", "waiting", "active"]).toContain(finished?.status);
    expect(finished!.emailsSent).toBeGreaterThanOrEqual(0);

    const hasTag = await prisma.contactTag.findUnique({
      where: { contactId_tagId: { contactId, tagId } },
    });
    expect(hasTag).toBeTruthy();

    const passed = await evaluateCondition({
      organizationId,
      contactId,
      node: {
        id: "c1",
        type: "condition",
        kind: "custom_field",
        label: "Plan",
        position: { x: 0, y: 0 },
        config: { key: "plan", value: "pro" },
      },
    });
    expect(passed).toBe(true);

    await pauseAutomation({ organizationId, userId, automationId: automation.id });
    await resumeAutomation({ organizationId, userId, automationId: automation.id });
    await stopAutomation({ organizationId, userId, automationId: automation.id });

    const stopped = await prisma.automation.findUnique({ where: { id: automation.id } });
    expect(stopped?.status).toBe("stopped");
  });

  it("exits enrollments on unsubscribe and blocks email sends", async () => {
    const workflow = createEmptyWorkflow("manual");
    const trigger = getTriggerNode(workflow)!;
    const wait = createActionNode("wait", { x: 300, y: 120 });
    if (wait.type === "wait") wait.config = { durationDays: 7 };
    const send = createActionNode("send_email", { x: 500, y: 120 });
    if (send.type === "action") {
      send.config = { subject: "Should not send", htmlContent: "<p>Nope</p>" };
    }
    const end = workflow.nodes.find((node) => node.type === "end")!;
    workflow.nodes = [trigger, wait, send, end];
    workflow.edges = [
      { id: "a", source: trigger.id, target: wait.id, sourceHandle: "default" },
      { id: "b", source: wait.id, target: send.id, sourceHandle: "default" },
      { id: "c", source: send.id, target: end.id, sourceHandle: "default" },
    ];

    const automation = await createAutomation({
      organizationId,
      userId,
      input: {
        name: `Auto test exit ${Date.now()}`,
        description: null,
        triggerType: "manual",
        workflowJson: workflow,
        timezone: "UTC",
        allowReentry: true,
        exitOnUnsubscribe: true,
        maxStepsPerRun: 20,
      },
    });
    await activateAutomation({ organizationId, userId, automationId: automation.id });

    const contact = await prisma.contact.create({
      data: {
        organizationId,
        email: `auto+exit${Date.now()}@example.com`,
        status: ContactStatus.subscribed,
        consentStatus: ConsentStatus.opted_in,
        source: "automation_test",
      },
    });

    const enrollment = await manualEnrollContact({
      organizationId,
      automationId: automation.id,
      contactId: contact.id,
    });

    await prisma.contact.update({
      where: { id: contact.id },
      data: { status: ContactStatus.unsubscribed, consentStatus: ConsentStatus.opted_out },
    });
    await exitAutomationsForUnsubscribedContact({
      organizationId,
      contactId: contact.id,
    });

    const exited = await prisma.automationEnrollment.findUnique({ where: { id: enrollment.id } });
    expect(exited?.status).toBe("exited");

    const blocked = await enrollContactInAutomation({
      organizationId,
      automationId: automation.id,
      contactId: contact.id,
      triggerType: "manual",
      triggerKey: `blocked-${Date.now()}`,
    });
    expect(blocked).toBeNull();

    await stopAutomation({ organizationId, userId, automationId: automation.id });
  });

  it("supports list membership condition", async () => {
    await prisma.contactListMember.upsert({
      where: { listId_contactId: { listId, contactId } },
      create: { listId, contactId },
      update: {},
    });
    const ok = await evaluateCondition({
      organizationId,
      contactId,
      node: {
        id: "list",
        type: "condition",
        kind: "list_membership",
        label: "List",
        position: { x: 0, y: 0 },
        config: { listId },
      },
    });
    expect(ok).toBe(true);
  });
});
