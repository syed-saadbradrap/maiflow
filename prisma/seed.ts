import { hashPassword } from "better-auth/crypto";
import {
  PrismaClient,
  CampaignStatus,
  ConsentStatus,
  ContactStatus,
} from "@prisma/client";
import { getStarterTemplates } from "../src/lib/email-designer/starters";
import { renderEmailHtml } from "../src/lib/email-designer/render";

const prisma = new PrismaClient();

async function main() {
  if (process.env.NODE_ENV === "production") {
    throw new Error("Refusing to seed production database");
  }

  console.log("Seeding MailFlow development data...");

  const passwordHash = await hashPassword("Password123!");

  const demoUser = await prisma.user.upsert({
    where: { email: "demo@mailflow.dev" },
    update: {
      name: "Demo Owner",
      emailVerified: true,
      platformRole: "super_admin",
      suspendedAt: null,
      suspendedReason: null,
    },
    create: {
      name: "Demo Owner",
      email: "demo@mailflow.dev",
      emailVerified: true,
      platformRole: "super_admin",
    },
  });

  await prisma.account.upsert({
    where: {
      id: "seed-demo-credential-account",
    },
    update: {
      password: passwordHash,
      userId: demoUser.id,
    },
    create: {
      id: "seed-demo-credential-account",
      accountId: demoUser.id,
      providerId: "credential",
      userId: demoUser.id,
      password: passwordHash,
    },
  });

  const memberUser = await prisma.user.upsert({
    where: { email: "member@mailflow.dev" },
    update: {
      name: "Demo Member",
      emailVerified: true,
    },
    create: {
      name: "Demo Member",
      email: "member@mailflow.dev",
      emailVerified: true,
    },
  });

  const memberPassword = await hashPassword("Password123!");
  await prisma.account.upsert({
    where: { id: "seed-member-credential-account" },
    update: {
      password: memberPassword,
      userId: memberUser.id,
    },
    create: {
      id: "seed-member-credential-account",
      accountId: memberUser.id,
      providerId: "credential",
      userId: memberUser.id,
      password: memberPassword,
    },
  });

  const organization = await prisma.organization.upsert({
    where: { slug: "acme-marketing" },
    update: {
      name: "Acme Marketing",
    },
    create: {
      name: "Acme Marketing",
      slug: "acme-marketing",
    },
  });

  await prisma.member.upsert({
    where: {
      organizationId_userId: {
        organizationId: organization.id,
        userId: demoUser.id,
      },
    },
    update: { role: "owner" },
    create: {
      organizationId: organization.id,
      userId: demoUser.id,
      role: "owner",
    },
  });

  await prisma.member.upsert({
    where: {
      organizationId_userId: {
        organizationId: organization.id,
        userId: memberUser.id,
      },
    },
    update: { role: "member" },
    create: {
      organizationId: organization.id,
      userId: memberUser.id,
      role: "member",
    },
  });

  await prisma.organizationSettings.upsert({
    where: { organizationId: organization.id },
    update: {
      fromName: "Acme Marketing",
      fromEmail: "hello@acme.example",
      replyToEmail: "support@acme.example",
      companyName: "Acme Marketing",
      mailingAddress: "100 Market Street, Suite 400, San Francisco, CA 94105",
      timezone: "UTC",
      campaignBatchSize: 100,
      campaignRatePerSecond: 20,
      campaignWorkerConcurrency: 2,
    },
    create: {
      organizationId: organization.id,
      fromName: "Acme Marketing",
      fromEmail: "hello@acme.example",
      replyToEmail: "support@acme.example",
      companyName: "Acme Marketing",
      mailingAddress: "100 Market Street, Suite 400, San Francisco, CA 94105",
      timezone: "UTC",
      campaignBatchSize: 100,
      campaignRatePerSecond: 20,
      campaignWorkerConcurrency: 2,
    },
  });

  await prisma.emailProviderConfig.upsert({
    where: {
      organizationId_name: {
        organizationId: organization.id,
        name: "Development outbox",
      },
    },
    update: {
      type: "development",
      isDefault: true,
      isActive: true,
      rateLimitPerSecond: 50,
    },
    create: {
      organizationId: organization.id,
      type: "development",
      name: "Development outbox",
      isDefault: true,
      isActive: true,
      rateLimitPerSecond: 50,
      config: { description: "Stores emails locally for testing" },
    },
  });

  const { ensureDefaultPlans } = await import("../src/server/services/plans");
  await ensureDefaultPlans();
  const growthPlan = await prisma.plan.findUniqueOrThrow({ where: { key: "growth" } });
  const freePlan = await prisma.plan.findUniqueOrThrow({ where: { key: "free" } });

  await prisma.billingAccount.upsert({
    where: { organizationId: organization.id },
    update: {
      planId: growthPlan.id,
      plan: "growth",
      status: "active",
      contactLimit: growthPlan.contactLimit,
      emailLimit: growthPlan.emailLimit,
      teamMemberLimit: growthPlan.teamMemberLimit,
      automationLimit: growthPlan.automationLimit,
      campaignLimit: growthPlan.campaignLimit,
      billingInterval: "monthly",
      paymentStatus: "n/a",
    },
    create: {
      organizationId: organization.id,
      planId: growthPlan.id,
      plan: "growth",
      status: "active",
      contactLimit: growthPlan.contactLimit,
      emailLimit: growthPlan.emailLimit,
      teamMemberLimit: growthPlan.teamMemberLimit,
      automationLimit: growthPlan.automationLimit,
      campaignLimit: growthPlan.campaignLimit,
      billingEmail: "billing@acme.example",
      billingInterval: "monthly",
      paymentStatus: "n/a",
    },
  });

  const secondOrg = await prisma.organization.upsert({
    where: { slug: "northstar-studio" },
    update: { name: "Northstar Studio" },
    create: {
      name: "Northstar Studio",
      slug: "northstar-studio",
      members: {
        create: {
          userId: demoUser.id,
          role: "owner",
        },
      },
      settings: { create: {} },
      billing: {
        create: {
          planId: freePlan.id,
          plan: "free",
          status: "active",
          contactLimit: freePlan.contactLimit,
          emailLimit: freePlan.emailLimit,
          teamMemberLimit: freePlan.teamMemberLimit,
          automationLimit: freePlan.automationLimit,
          campaignLimit: freePlan.campaignLimit,
        },
      },
    },
  });

  await prisma.billingAccount.upsert({
    where: { organizationId: secondOrg.id },
    update: {
      planId: freePlan.id,
      plan: "free",
      status: "active",
      contactLimit: freePlan.contactLimit,
      emailLimit: freePlan.emailLimit,
      teamMemberLimit: freePlan.teamMemberLimit,
      automationLimit: freePlan.automationLimit,
      campaignLimit: freePlan.campaignLimit,
    },
    create: {
      organizationId: secondOrg.id,
      planId: freePlan.id,
      plan: "free",
      status: "active",
      contactLimit: freePlan.contactLimit,
      emailLimit: freePlan.emailLimit,
      teamMemberLimit: freePlan.teamMemberLimit,
      automationLimit: freePlan.automationLimit,
      campaignLimit: freePlan.campaignLimit,
    },
  });

  const list = await prisma.contactList.upsert({
    where: {
      organizationId_name: {
        organizationId: organization.id,
        name: "Newsletter",
      },
    },
    update: {},
    create: {
      organizationId: organization.id,
      name: "Newsletter",
      description: "Primary product newsletter audience",
    },
  });

  const vipTag = await prisma.tag.upsert({
    where: {
      organizationId_name: {
        organizationId: organization.id,
        name: "VIP",
      },
    },
    update: {},
    create: {
      organizationId: organization.id,
      name: "VIP",
      color: "#059669",
    },
  });

  await prisma.segment.upsert({
    where: {
      organizationId_name: {
        organizationId: organization.id,
        name: "Active subscribers",
      },
    },
    update: {},
    create: {
      organizationId: organization.id,
      name: "Active subscribers",
      description: "Contacts with subscribed status",
      rules: {
        operator: "and",
        conditions: [{ field: "status", op: "eq", value: "subscribed" }],
      },
    },
  });

  const template = await prisma.emailTemplate.upsert({
    where: {
      organizationId_name: {
        organizationId: organization.id,
        name: "Welcome series",
      },
    },
    update: {
      category: "welcome",
    },
    create: {
      organizationId: organization.id,
      name: "Welcome series",
      description: "Seeded welcome template",
      subject: "Welcome to {{company|Acme}}",
      previewText: "Thanks for joining",
      htmlContent:
        "<h1>Welcome!</h1><p>Thanks for joining Acme Marketing.</p><p><a href=\"{{unsubscribe_url}}\">Unsubscribe</a></p>",
      category: "welcome",
      isSystem: false,
    },
  });

  // Keep seed idempotent for timeline/consent/notes
  await prisma.contactNote.deleteMany({ where: { organizationId: organization.id } });
  await prisma.contactEvent.deleteMany({ where: { organizationId: organization.id } });
  await prisma.consentEvent.deleteMany({ where: { organizationId: organization.id } });

  const contactSeeds = [
    {
      email: "ava@example.com",
      firstName: "Ava",
      lastName: "Nguyen",
      company: "Northwind",
      phone: "+1-555-0101",
      status: ContactStatus.subscribed,
      consentStatus: ConsentStatus.opted_in,
    },
    {
      email: "ben@example.com",
      firstName: "Ben",
      lastName: "Ortiz",
      company: "Contoso",
      status: ContactStatus.subscribed,
      consentStatus: ConsentStatus.opted_in,
    },
    {
      email: "cara@example.com",
      firstName: "Cara",
      lastName: "Singh",
      company: "Fabrikam",
      status: ContactStatus.subscribed,
      consentStatus: ConsentStatus.opted_in,
    },
    {
      email: "diego@example.com",
      firstName: "Diego",
      lastName: "Martinez",
      company: "Adventure Works",
      status: ContactStatus.unsubscribed,
      consentStatus: ConsentStatus.opted_out,
      suppressed: false,
    },
    {
      email: "elena@example.com",
      firstName: "Elena",
      lastName: "Petrova",
      company: "Wide World",
      status: ContactStatus.subscribed,
      consentStatus: ConsentStatus.pending,
    },
    {
      email: "farah@example.com",
      firstName: "Farah",
      lastName: "Hassan",
      company: "Litware",
      status: ContactStatus.bounced,
      consentStatus: ConsentStatus.opted_in,
    },
    {
      email: "gabe@example.com",
      firstName: "Gabe",
      lastName: "Coleman",
      company: "Tailspin",
      status: ContactStatus.suppressed,
      consentStatus: ConsentStatus.opted_out,
      suppressed: true,
    },
    {
      email: "hana@example.com",
      firstName: "Hana",
      lastName: "Kim",
      company: "Blue Yonder",
      status: ContactStatus.subscribed,
      consentStatus: ConsentStatus.opted_in,
    },
  ];

  for (let index = 0; index < contactSeeds.length; index += 1) {
    const seedContact = contactSeeds[index];
    const createdAt = new Date();
    createdAt.setDate(createdAt.getDate() - (contactSeeds.length - index));

    const contact = await prisma.contact.upsert({
      where: {
        organizationId_email: {
          organizationId: organization.id,
          email: seedContact.email,
        },
      },
      update: {
        firstName: seedContact.firstName,
        lastName: seedContact.lastName,
        company: seedContact.company,
        phone: seedContact.phone ?? null,
        status: seedContact.status,
        consentStatus: seedContact.consentStatus,
        consentSource: "seed",
        consentAt: createdAt,
        suppressed: seedContact.suppressed ?? false,
        source: "seed",
        customFields: { plan: index % 2 === 0 ? "pro" : "starter" },
        lastActivityAt: createdAt,
      },
      create: {
        organizationId: organization.id,
        email: seedContact.email,
        firstName: seedContact.firstName,
        lastName: seedContact.lastName,
        company: seedContact.company,
        phone: seedContact.phone ?? null,
        status: seedContact.status,
        consentStatus: seedContact.consentStatus,
        consentSource: "seed",
        consentAt: createdAt,
        suppressed: seedContact.suppressed ?? false,
        source: "seed",
        customFields: { plan: index % 2 === 0 ? "pro" : "starter" },
        subscribedAt: seedContact.status === ContactStatus.subscribed ? createdAt : null,
        unsubscribedAt: seedContact.status === ContactStatus.unsubscribed ? createdAt : null,
        bouncedAt: seedContact.status === ContactStatus.bounced ? createdAt : null,
        lastActivityAt: createdAt,
        createdAt,
      },
    });

    await prisma.consentEvent.create({
      data: {
        organizationId: organization.id,
        contactId: contact.id,
        status: seedContact.consentStatus,
        source: "seed",
      },
    });

    await prisma.contactEvent.create({
      data: {
        organizationId: organization.id,
        contactId: contact.id,
        type: "created",
        title: "Contact seeded",
        description: "Development seed contact",
      },
    });

    if (index < 4) {
      await prisma.contactEvent.create({
        data: {
          organizationId: organization.id,
          contactId: contact.id,
          type: "opened",
          title: "Opened campaign email",
          description: "March product update",
        },
      });
    }
    if (index < 2) {
      await prisma.contactEvent.create({
        data: {
          organizationId: organization.id,
          contactId: contact.id,
          type: "clicked",
          title: "Clicked campaign link",
          description: "Product docs CTA",
        },
      });
    }

    await prisma.contactNote.create({
      data: {
        organizationId: organization.id,
        contactId: contact.id,
        authorId: demoUser.id,
        body: `Seed note for ${seedContact.firstName}`,
      },
    });

    await prisma.contactListMember.upsert({
      where: {
        listId_contactId: {
          listId: list.id,
          contactId: contact.id,
        },
      },
      update: {},
      create: {
        listId: list.id,
        contactId: contact.id,
      },
    });

    if (index < 3) {
      await prisma.contactTag.upsert({
        where: {
          contactId_tagId: {
            contactId: contact.id,
            tagId: vipTag.id,
          },
        },
        update: {},
        create: {
          contactId: contact.id,
          tagId: vipTag.id,
        },
      });
    }
  }

  // Tenant isolation fixture: contact only in Northstar Studio
  await prisma.contact.upsert({
    where: {
      organizationId_email: {
        organizationId: secondOrg.id,
        email: "northstar-only@example.com",
      },
    },
    update: {},
    create: {
      organizationId: secondOrg.id,
      email: "northstar-only@example.com",
      firstName: "North",
      lastName: "Star",
      status: ContactStatus.subscribed,
      consentStatus: ConsentStatus.opted_in,
      source: "seed",
    },
  });

  await prisma.campaign.deleteMany({
    where: {
      organizationId: organization.id,
      name: { in: ["March product update", "Welcome drip kickoff", "Draft: Spring promo"] },
    },
  });

  await prisma.campaign.createMany({
    data: [
      {
        organizationId: organization.id,
        name: "March product update",
        subject: "What's new this month",
        status: CampaignStatus.sent,
        templateId: template.id,
        sentAt: new Date(Date.now() - 1000 * 60 * 60 * 24 * 3),
        emailsSent: 820,
        emailsDelivered: 798,
        emailsOpened: 312,
        emailsClicked: 87,
        emailsBounced: 12,
      },
      {
        organizationId: organization.id,
        name: "Welcome drip kickoff",
        subject: "Getting started with Acme",
        status: CampaignStatus.sent,
        templateId: template.id,
        sentAt: new Date(Date.now() - 1000 * 60 * 60 * 24 * 8),
        emailsSent: 540,
        emailsDelivered: 531,
        emailsOpened: 241,
        emailsClicked: 63,
      },
      {
        organizationId: organization.id,
        name: "Draft: Spring promo",
        subject: "Spring offers inside",
        status: CampaignStatus.draft,
        emailsSent: 0,
        emailsDelivered: 0,
      },
    ],
  });

  const welcomeWorkflow = {
    version: 1 as const,
    settings: {
      timezone: "UTC",
      allowReentry: false,
      exitOnUnsubscribe: true,
      maxStepsPerRun: 100,
    },
    nodes: [
      {
        id: "seed-trigger",
        type: "trigger" as const,
        kind: "contact.subscribed" as const,
        label: "Contact subscribes",
        position: { x: 60, y: 140 },
        config: {},
      },
      {
        id: "seed-send",
        type: "action" as const,
        kind: "send_email" as const,
        label: "Send welcome email",
        position: { x: 320, y: 140 },
        config: {
          subject: "Welcome to Acme!",
          htmlContent:
            "<p>Hi {{first_name|there}},</p><p>Thanks for joining Acme Marketing.</p>",
          templateId: template.id,
        },
      },
      {
        id: "seed-end",
        type: "end" as const,
        kind: "end" as const,
        label: "End",
        position: { x: 580, y: 140 },
        config: {},
      },
    ],
    edges: [
      { id: "seed-e1", source: "seed-trigger", target: "seed-send", sourceHandle: "default" as const },
      { id: "seed-e2", source: "seed-send", target: "seed-end", sourceHandle: "default" as const },
    ],
  };

  await prisma.automation.upsert({
    where: {
      organizationId_name: {
        organizationId: organization.id,
        name: "Welcome automation",
      },
    },
    update: {
      workflowJson: welcomeWorkflow,
      triggerType: "contact.subscribed",
      triggerConfig: {},
    },
    create: {
      organizationId: organization.id,
      name: "Welcome automation",
      description: "Send a welcome email after signup",
      status: "draft",
      triggerType: "contact.subscribed",
      triggerConfig: {},
      workflowJson: welcomeWorkflow,
      timezone: "UTC",
      allowReentry: false,
      exitOnUnsubscribe: true,
      maxStepsPerRun: 100,
      version: 1,
    },
  });

  const newsletterFormDoc = {
    version: 1 as const,
    formType: "embedded" as const,
    fields: [
      {
        id: "email",
        kind: "email" as const,
        label: "Email",
        placeholder: "you@example.com",
        required: true,
      },
      {
        id: "first",
        kind: "first_name" as const,
        label: "First name",
        placeholder: "Alex",
        required: false,
      },
      {
        id: "consent",
        kind: "consent" as const,
        label: "I agree to receive marketing emails from Acme",
        required: true,
      },
    ],
    style: {
      backgroundColor: "#ffffff",
      textColor: "#0f172a",
      labelColor: "#334155",
      borderColor: "#cbd5e1",
      buttonBackground: "#059669",
      buttonTextColor: "#ffffff",
      buttonLabel: "Subscribe",
      borderRadius: 10,
      fontFamily: "Georgia, 'Times New Roman', serif",
      fontSize: 16,
      maxWidth: 420,
      padding: 24,
    },
    settings: {
      listIds: [list.id],
      tagIds: [],
      source: "newsletter_signup",
      recordConsent: true,
      doubleOptIn: false,
      confirmationEmailSubject: "Confirm your subscription",
      confirmationEmailHtml:
        "<p>Confirm: <a href=\"{{confirm_url}}\">Confirm subscription</a></p>",
      thankYouMessage: "Thanks for joining Acme!",
      redirectUrl: null,
      honeypotEnabled: true,
      captchaEnabled: false,
    },
  };

  const signupForm = await prisma.signupForm.upsert({
    where: {
      organizationId_name: {
        organizationId: organization.id,
        name: "Newsletter signup",
      },
    },
    update: {
      status: "published",
      formType: "embedded",
      formJson: newsletterFormDoc,
      settings: newsletterFormDoc.settings,
      config: { listIds: [list.id], source: "newsletter_signup" },
      publishedAt: new Date(),
    },
    create: {
      organizationId: organization.id,
      name: "Newsletter signup",
      status: "published",
      formType: "embedded",
      formJson: newsletterFormDoc,
      settings: newsletterFormDoc.settings,
      config: { listIds: [list.id], source: "newsletter_signup" },
      publishedAt: new Date(),
    },
  });

  await prisma.landingPage.upsert({
    where: {
      organizationId_slug: {
        organizationId: organization.id,
        slug: "welcome",
      },
    },
    update: {
      status: "published",
      signupFormId: signupForm.id,
      seoTitle: "Welcome to Acme Marketing",
      metaDescription: "Subscribe for product updates and tips.",
      publishedAt: new Date(),
      pageJson: {
        version: 1,
        settings: {
          backgroundColor: "#f8fafc",
          textColor: "#0f172a",
          maxWidth: 880,
          fontFamily: "Georgia, 'Times New Roman', serif",
        },
        blocks: [
          {
            id: "h1",
            type: "heading",
            content: "Grow with Acme",
            level: 1,
            align: "center",
          },
          {
            id: "t1",
            type: "text",
            content: "Join our newsletter for campaigns, automations, and growth tips.",
            align: "center",
          },
          {
            id: "f1",
            type: "signup_form",
            formId: signupForm.id,
            heading: "Subscribe",
          },
          {
            id: "ft",
            type: "footer",
            content: "© Acme Marketing",
          },
        ],
      },
    },
    create: {
      organizationId: organization.id,
      name: "Welcome landing page",
      slug: "welcome",
      status: "published",
      signupFormId: signupForm.id,
      seoTitle: "Welcome to Acme Marketing",
      metaDescription: "Subscribe for product updates and tips.",
      publishedAt: new Date(),
      pageJson: {
        version: 1,
        settings: {
          backgroundColor: "#f8fafc",
          textColor: "#0f172a",
          maxWidth: 880,
          fontFamily: "Georgia, 'Times New Roman', serif",
        },
        blocks: [
          {
            id: "h1",
            type: "heading",
            content: "Grow with Acme",
            level: 1,
            align: "center",
          },
          {
            id: "t1",
            type: "text",
            content: "Join our newsletter for campaigns, automations, and growth tips.",
            align: "center",
          },
          {
            id: "f1",
            type: "signup_form",
            formId: signupForm.id,
            heading: "Subscribe",
          },
          {
            id: "ft",
            type: "footer",
            content: "© Acme Marketing",
          },
        ],
      },
    },
  });

  await prisma.activity.deleteMany({ where: { organizationId: organization.id } });
  await prisma.activity.createMany({
    data: [
      {
        organizationId: organization.id,
        type: "campaign.sent",
        title: "March product update sent",
        description: "820 emails queued for delivery",
      },
      {
        organizationId: organization.id,
        type: "contact.imported",
        title: "Contacts seeded",
        description: "8 demo contacts added to Newsletter",
      },
      {
        organizationId: organization.id,
        type: "template.created",
        title: "Welcome series template ready",
        description: "Available for campaigns and automations",
      },
      {
        organizationId: secondOrg.id,
        type: "organization.created",
        title: "Northstar Studio workspace created",
        description: "Secondary workspace for switcher testing",
      },
    ],
  });

  await prisma.auditLog.create({
    data: {
      organizationId: organization.id,
      userId: demoUser.id,
      action: "seed.completed",
      resourceType: "organization",
      resourceId: organization.id,
      metadata: { environment: "development" },
    },
  });

  const starters = getStarterTemplates();
  for (const starter of starters) {
    await prisma.emailTemplate.upsert({
      where: {
        organizationId_name: {
          organizationId: organization.id,
          name: starter.name,
        },
      },
      update: {
        description: starter.description,
        subject: starter.subject,
        previewText: starter.previewText,
        category: starter.category,
        isSystem: true,
        htmlContent: renderEmailHtml(starter.document),
        editorJson: starter.document as object,
      },
      create: {
        organizationId: organization.id,
        name: starter.name,
        description: starter.description,
        subject: starter.subject,
        previewText: starter.previewText,
        category: starter.category,
        isSystem: true,
        htmlContent: renderEmailHtml(starter.document),
        editorJson: starter.document as object,
        createdById: demoUser.id,
      },
    });
  }

  console.log("Seed complete");
  console.log("Demo owner: demo@mailflow.dev / Password123!");
  console.log("Demo member: member@mailflow.dev / Password123!");
  console.log("Workspaces: Acme Marketing, Northstar Studio");
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
