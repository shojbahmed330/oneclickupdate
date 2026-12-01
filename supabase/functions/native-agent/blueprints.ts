// One machine-readable source for the screen blueprints. The spec prompt and
// contract defaults both read from here, so a blueprint cannot drift from the
// generator prompt.

export type BlueprintKind = "list" | "form" | "detail" | "dashboard";

export type BlueprintScreen = {
  key: string;
  label: string;
  route: string;
  purpose: string;
  sections: string[];
  states: string[];
  actions: string[];
  navigation: string[];
};

export type BlueprintArchetype =
  | "commerce"
  | "learning"
  | "booking"
  | "saas"
  | "finance"
  | "social";

const LIST: Pick<BlueprintScreen, "sections" | "states"> = {
  sections: ["appBar", "list"],
  states: ["loading", "empty", "error", "content"],
};
const FORM: Pick<BlueprintScreen, "sections" | "states"> = {
  sections: ["appBar", "form"],
  states: ["idle", "validating", "submitting", "success", "error"],
};
const DETAIL: Pick<BlueprintScreen, "sections" | "states"> = {
  sections: ["appBar", "summary", "actions"],
  states: ["loading", "error", "content"],
};
const DASHBOARD: Pick<BlueprintScreen, "sections" | "states"> = {
  sections: ["appBar", "header", "list", "summary"],
  states: ["loading", "empty", "error", "content"],
};

const KIND: Record<BlueprintKind, Pick<BlueprintScreen, "sections" | "states">> = {
  list: LIST,
  form: FORM,
  detail: DETAIL,
  dashboard: DASHBOARD,
};

function s(
  key: string,
  label: string,
  route: string,
  purpose: string,
  kind: BlueprintKind,
  actions: string[] = [],
  navigation: string[] = [],
): BlueprintScreen {
  return {
    key,
    label,
    route,
    purpose,
    ...KIND[kind],
    actions,
    navigation,
  };
}

/** Screens every multi-feature app needs; utility apps skip these. */
function shared(): BlueprintScreen[] {
  return [
    s("onboarding", "Onboarding", "/onboarding", "Introduce the app and its main value.", "form", ["Get started -> /login", "Skip -> /"], []),
    s("login", "Login", "/login", "Sign in to the account.", "form", ["Sign in -> /", "Create account -> /signup"], ["/", "/signup"]),
    s("signup", "Sign up", "/signup", "Create a new account.", "form", ["Create account -> /", "Sign in -> /login"], ["/", "/login"]),
    s("profile", "Profile", "/profile", "Review and edit the user profile.", "detail", ["Edit profile", "Open orders", "Sign out -> /login"], ["/login"]),
    s("settings", "Settings", "/settings", "Adjust theme, language and notifications.", "form", ["Toggle theme", "Change language", "Sign out -> /login"], ["/login"]),
  ];
}

const COMMERCE: BlueprintScreen[] = [
  ...shared(),
  s("home", "Home", "/", "Search, browse categories and featured products.", "dashboard", ["Search", "Open category -> /categories", "Open product -> /product/:id", "Open cart -> /cart"], ["/categories", "/product/:id", "/cart"]),
  s("categories", "Categories", "/categories", "Browse the product categories.", "list", ["Open category -> /products"], ["/products"]),
  s("product-list", "Products", "/products", "Filter and sort the products in a category.", "list", ["Sort", "Filter", "Open product -> /product/:id"], ["/product/:id"]),
  s("product-detail", "Product", "/product/:id", "Review a product and add it to the cart.", "detail", ["Add to cart", "Add to wishlist", "Buy now -> /checkout"], ["/checkout"]),
  s("search", "Search", "/search", "Search products and open a result.", "list", ["Search", "Open product -> /product/:id"], ["/product/:id"]),
  s("wishlist", "Wishlist", "/wishlist", "Review saved products.", "list", ["Remove", "Add to cart", "Open product -> /product/:id"], ["/product/:id"]),
  s("cart", "Cart", "/cart", "Review items, change quantities and check out.", "list", ["Change quantity", "Remove", "Checkout -> /checkout"], ["/checkout", "/product/:id"]),
  s("checkout", "Checkout", "/checkout", "Confirm address, delivery and payment.", "form", ["Place order -> /orders"], ["/orders"]),
  s("orders", "Orders", "/orders", "Browse past orders.", "list", ["Open order -> /orders/:id"], ["/orders/:id"]),
  s("order-detail", "Order detail", "/orders/:id", "Review one order and its status.", "detail", ["Reorder", "Open product -> /product/:id"], ["/product/:id"]),
];

const LEARNING: BlueprintScreen[] = [
  ...shared(),
  s("dashboard", "Dashboard", "/", "Continue learning and see the weekly streak.", "dashboard", ["Open course -> /courses/:id", "Open lesson -> /lessons/:id", "Open quiz -> /quizzes/:id"], ["/courses/:id", "/lessons/:id", "/quizzes/:id"]),
  s("courses", "Courses", "/courses", "Browse and enroll in courses.", "list", ["Filter", "Open course -> /courses/:id", "Enroll"], ["/courses/:id"]),
  s("course-detail", "Course detail", "/courses/:id", "Review the syllabus and progress.", "detail", ["Enroll", "Continue -> /lessons/:id"], ["/lessons/:id"]),
  s("lessons", "Lessons", "/lessons", "Browse the course lessons.", "list", ["Open lesson -> /lessons/:id"], ["/lessons/:id"]),
  s("lesson-detail", "Lesson", "/lessons/:id", "Read the lesson and mark it complete.", "detail", ["Mark complete", "Next -> /lessons/:id", "Open quiz -> /quizzes/:id"], ["/lessons/:id", "/quizzes/:id"]),
  s("quizzes", "Quizzes", "/quizzes", "Browse quizzes and best scores.", "list", ["Start quiz -> /quizzes/:id", "Retry -> /quizzes/:id"], ["/quizzes/:id"]),
  s("quiz-detail", "Quiz", "/quizzes/:id", "Answer the questions and submit.", "form", ["Answer", "Submit", "Review result"], []),
  s("progress", "Progress", "/progress", "Review completion and streaks.", "dashboard", ["Filter period"], []),
  s("assignments", "Assignments", "/assignments", "Browse assignments and due dates.", "list", ["Open assignment", "Submit"], []),
  s("notifications", "Notifications", "/notifications", "Read updates and mark them read.", "list", ["Mark read", "Open item -> /"], ["/"]),
];

const BOOKING: BlueprintScreen[] = [
  ...shared(),
  s("home", "Home", "/", "Browse services and book a slot.", "dashboard", ["Open service -> /services/:id", "Open bookings -> /bookings"], ["/services/:id", "/bookings"]),
  s("services", "Services", "/services", "Browse available services.", "list", ["Open service -> /services/:id"], ["/services/:id"]),
  s("service-detail", "Service", "/services/:id", "Review a service and pick a time.", "detail", ["Pick slot -> /slots"], ["/slots"]),
  s("staff", "Staff", "/staff", "Choose a staff member.", "list", ["Select staff -> /calendar"], ["/calendar"]),
  s("calendar", "Calendar", "/calendar", "Choose a date.", "form", ["Continue -> /slots"], ["/slots"]),
  s("slots", "Slots", "/slots", "Choose an available time.", "list", ["Select slot -> /booking-form"], ["/booking-form"]),
  s("booking-form", "Booking form", "/booking-form", "Confirm the booking details.", "form", ["Confirm -> /confirmation"], ["/confirmation"]),
  s("confirmation", "Confirmation", "/confirmation", "See the confirmed booking.", "detail", ["View bookings -> /bookings"], ["/bookings"]),
  s("bookings", "My bookings", "/bookings", "Browse upcoming and past bookings.", "list", ["Open booking -> /bookings/:id"], ["/bookings/:id"]),
  s("booking-detail", "Booking detail", "/bookings/:id", "Review or cancel a booking.", "detail", ["Cancel", "Rebook -> /services/:id"], ["/services/:id"]),
];

const SAAS: BlueprintScreen[] = [
  ...shared(),
  s("dashboard", "Dashboard", "/", "See the workspace metrics and activity.", "dashboard", ["Open project -> /projects/:id", "Open tasks -> /tasks"], ["/projects/:id", "/tasks"]),
  s("projects", "Projects", "/projects", "Browse projects.", "list", ["Open project -> /projects/:id", "Create project"], ["/projects/:id"]),
  s("project-detail", "Project", "/projects/:id", "Review a project and its tasks.", "detail", ["Open task -> /tasks/:id", "Edit project"], ["/tasks/:id"]),
  s("tasks", "Tasks", "/tasks", "Browse and filter tasks.", "list", ["Filter", "Open task -> /tasks/:id", "Create task"], ["/tasks/:id"]),
  s("task-detail", "Task", "/tasks/:id", "Review and update a task.", "detail", ["Change status", "Assign member -> /team/:id"], ["/team/:id"]),
  s("team", "Team", "/team", "Browse workspace members.", "list", ["Open member -> /team/:id"], ["/team/:id"]),
  s("member-detail", "Member", "/team/:id", "Review a member and their tasks.", "detail", ["Open task -> /tasks/:id"], ["/tasks/:id"]),
  s("billing", "Billing", "/billing", "Review the plan and payment method.", "form", ["Change plan -> /invoices", "Update payment"], ["/invoices"]),
  s("invoices", "Invoices", "/invoices", "Browse invoices.", "list", ["Open invoice"], []),
  s("notifications", "Notifications", "/notifications", "Read workspace updates.", "list", ["Mark read"], []),
];

const FINANCE: BlueprintScreen[] = [
  ...shared(),
  s("home", "Home", "/", "See balances and recent transactions.", "dashboard", ["Open account -> /accounts/:id", "Open transactions -> /transactions"], ["/accounts/:id", "/transactions"]),
  s("accounts", "Accounts", "/accounts", "Browse accounts.", "list", ["Open account -> /accounts/:id"], ["/accounts/:id"]),
  s("account-detail", "Account", "/accounts/:id", "Review one account and its transactions.", "detail", ["Open transaction -> /transactions/:id"], ["/transactions/:id"]),
  s("transactions", "Transactions", "/transactions", "Search and filter transactions.", "list", ["Filter", "Open transaction -> /transactions/:id"], ["/transactions/:id"]),
  s("transaction-detail", "Transaction", "/transactions/:id", "Review one transaction.", "detail", ["Edit category", "Delete"], []),
  s("budget", "Budget", "/budget", "Review the monthly budget.", "dashboard", ["Open category -> /budget/:id"], ["/budget/:id"]),
  s("budget-detail", "Budget category", "/budget/:id", "Review one budget category.", "detail", ["Edit limit"], []),
  s("bills", "Bills", "/bills", "Browse upcoming bills.", "list", ["Mark paid", "Open bill -> /bills/:id"], ["/bills/:id"]),
  s("bill-detail", "Bill", "/bills/:id", "Review one bill.", "detail", ["Mark paid", "Delete"], []),
  s("reports", "Reports", "/reports", "Review spending reports.", "dashboard", ["Filter period"], []),
];

const SOCIAL: BlueprintScreen[] = [
  ...shared(),
  s("feed", "Feed", "/", "Browse posts from people you follow.", "list", ["Like", "Comment", "Open post -> /posts/:id", "Create post -> /create"], ["/posts/:id", "/create"]),
  s("post-detail", "Post", "/posts/:id", "Read a post and its comments.", "detail", ["Like", "Comment", "Share"], []),
  s("create", "Create post", "/create", "Write and publish a post.", "form", ["Publish -> /"], ["/"]),
  s("search", "Search", "/search", "Find people and posts.", "list", ["Search", "Open post -> /posts/:id", "Open profile -> /profile"], ["/posts/:id", "/profile"]),
  s("notifications", "Notifications", "/notifications", "Read likes, comments and follows.", "list", ["Mark read", "Open post -> /posts/:id"], ["/posts/:id"]),
  s("chat-list", "Messages", "/chats", "Browse conversations.", "list", ["Open chat -> /chats/:id"], ["/chats/:id"]),
  s("chat", "Chat", "/chats/:id", "Send and read messages.", "form", ["Send message"], []),
  s("edit-profile", "Edit profile", "/profile/edit", "Update the profile and photo.", "form", ["Save -> /profile"], ["/profile"]),
  s("followers", "Followers", "/followers", "Browse followers and following.", "list", ["Follow", "Open profile -> /profile"], ["/profile"]),
  s("reports", "Reports", "/reports", "Review moderation reports.", "list", ["Open report", "Resolve"], []),
];

export const BLUEPRINTS: Record<BlueprintArchetype, BlueprintScreen[]> = {
  commerce: COMMERCE,
  learning: LEARNING,
  booking: BOOKING,
  saas: SAAS,
  finance: FINANCE,
  social: SOCIAL,
};

export function isBlueprintArchetype(value: string): value is BlueprintArchetype {
  return value in BLUEPRINTS;
}

/** Prompt text for the spec model, generated from the catalog. */
export function blueprintPrompt(): string {
  const names: Record<BlueprintArchetype, string> = {
    commerce: "commerce",
    learning: "learning",
    booking: "booking",
    saas: "saas",
    finance: "finance",
    social: "social",
  };
  return (Object.keys(BLUEPRINTS) as BlueprintArchetype[])
    .map((archetype) => {
      const screens = BLUEPRINTS[archetype]
        .map((screen) => `${screen.key} (${screen.route})`)
        .join(", ");
      return `  ${names[archetype]}: ${screens}.`;
    })
    .join("\n");
}

/**
 * Fills empty contract fields from the matching blueprint screen. Explicit
 * model output wins; this only enriches screens the model left thin.
 */
export function applyBlueprintDefaults(
  spec: { archetype?: string; screens: Array<Record<string, unknown>> },
): void {
  const archetype = String(spec.archetype ?? "");
  if (!isBlueprintArchetype(archetype)) return;
  const catalog = new Map(
    BLUEPRINTS[archetype].map((screen) => [screen.key, screen]),
  );
  for (const screen of spec.screens) {
    const blueprint = catalog.get(String(screen.key ?? ""));
    if (!blueprint) continue;
    const fill = (field: "sections" | "states" | "actions" | "navigation") => {
      const value = screen[field];
      if (!Array.isArray(value) || value.length === 0) {
        screen[field] = [...blueprint[field]];
      }
    };
    fill("sections");
    fill("states");
    fill("actions");
    fill("navigation");
  }
}
