export const LAUNCH_PAGES = {
  pricing: {
    label: "Pricing",
    title: "SAT Studio pricing",
    description:
      "Explore the planned passes for written SAT practice exam reviews.",
    intro: "These passes are planned offers. Checkout is in testing and live purchases are closed.",
    sections: [
      {
        title: "SAT Feedback Pass",
        body: "One written review of a completed SAT Studio practice exam. You can request the review during the 30-day pass term.",
      },
      {
        title: "SAT Feedback Pass Plus",
        body: "Three written reviews of completed SAT Studio practice exams. You can request them during the 90-day pass term.",
      },
      {
        title: "What a review includes",
        body: "Each written review identifies two skills to focus on and gives you a seven-day practice plan. Passes are one-time purchases in Egyptian pounds. The term begins when a live payment is confirmed. Passes have no automatic renewal.",
      },
    ],
  },
  privacy: {
    label: "Privacy",
    title: "Privacy policy",
    description: "How SAT Studio uses account, learning, classroom and checkout information.",
    intro: "This policy covers the information you provide and the records created when you use SAT Studio.",
    sections: [
      {
        title: "Account and learning records",
        body: "We use your account details to provide access, verify your email address and help you recover your account. We save the learning records you create, including practice answers, exam results and study plans, so you can review your progress and continue your work.",
      },
      {
        title: "Classrooms and connected accounts",
        body: "Classroom participants can see classroom information according to their role and permissions. Parent access to individual progress requires student approval. Students decide separately whether to share classroom assignment summaries with a connected parent. You can review and revoke connected account permissions in SAT Studio.",
      },
      {
        title: "Service providers",
        body: "Hosting, storage and email providers process information to operate the service. When you use an AI-assisted feature, SAT Studio may send the configured AI provider the information needed to respond. Opening Desmos connects your browser to Desmos. SAT Studio does not send your questions, answers or profile to the calculator. Paymob handles payment details on its hosted checkout. SAT Studio records order and payment status to verify purchases, administer passes and reconcile refunds.",
      },
      {
        title: "Your choices and requests",
        body: "Edit your profile in Settings. Students can manage family access in Parent Connections. For privacy, access, correction or deletion requests, choose Support requests in Help & guides or check the public Help page for contact options. Please keep passwords, verification links and card numbers out of support messages.",
      },
    ],
  },
  terms: {
    label: "Terms",
    title: "Terms of service",
    description: "The terms for using SAT Studio practice, classrooms and prepaid passes.",
    intro: "These terms apply when you use SAT Studio, including its study tools and classroom features.",
    sections: [
      {
        title: "Using your account",
        body: "Use an account you are authorized to access and keep your credentials private. If applicable law requires consent from a parent or guardian for you to use the service, obtain it before creating an account.",
      },
      {
        title: "Classroom materials and learner records",
        body: "Share materials only when you have permission to use and distribute them. Access and share learner records only for an authorized purpose. Course enrollment and connected account permissions determine what you can see in SAT Studio.",
      },
      {
        title: "Independent SAT practice",
        body: "SAT Studio is independent of College Board and provides practice results for study planning. Use College Board for official exams and score reports. Practice results and AI guidance do not guarantee an outcome on test day.",
      },
      {
        title: "Prepaid passes",
        body: "The price, term and included services of any paid pass are shown before purchase. A pass begins when payment is confirmed and runs for its stated term. Each purchase has its own term and no automatic renewal. Live purchases are currently closed.",
      },
    ],
  },
  refunds: {
    label: "Refunds",
    title: "Refunds and payment support",
    description: "How to get payment help and what Paymob test orders mean.",
    intro: "SAT Studio checkout is in testing. Test orders do not charge you or activate a paid pass.",
    sections: [
      {
        title: "Questions about an order",
        body: "Open Support requests in Help & guides or check the public Help page for contact options. Include your SAT Studio order reference and a brief description of the issue. Leave passwords, verification links and card numbers out of your message.",
      },
      {
        title: "Live purchases and refunds",
        body: "Live purchases are closed. When sales open, the refund eligibility and request window for a pass will be available before payment. Any approved refund will be processed through Paymob, with the verified outcome reflected in SAT Studio order history.",
      },
    ],
  },
} as const;

export type LaunchPage = keyof typeof LAUNCH_PAGES;

export const LAUNCH_PAGE_KEYS = Object.keys(LAUNCH_PAGES) as LaunchPage[];

export function isLaunchPage(value: string): value is LaunchPage {
  return Object.hasOwn(LAUNCH_PAGES, value);
}
