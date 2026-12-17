import { test, expect } from "@playwright/test";
test("admin publishes, student joins and submits, admin reviews answers", async ({
  page,
  browser,
}) => {
  await page.goto("/");
  await page.getByLabel("Email address").fill("teacher@example.com");
  await page
    .getByLabel("Password", { exact: true })
    .fill("test-teacher-password");
  await page
    .getByRole("button", { name: "Sign in", exact: true })
    .last()
    .click();
  await expect(
    page.getByRole("heading", { name: "Hello, Jordan." }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Create a quiz", exact: true })
    .click();
  await page.getByLabel("Quiz title").fill("A curious little quiz");
  await page.getByLabel("Seconds per question").fill("120");
  await page
    .getByLabel("Description")
    .fill("Let’s explore the basics together.");
  await page.getByLabel("Question", { exact: true }).fill("What is 2 + 2?");
  for (const [i, value] of ["3", "4", "5", "6"].entries())
    await page
      .getByRole("textbox", { name: `Question 1, option ${i + 1}` })
      .fill(value);
  await page.getByRole("radio", { name: "Mark option 2 correct" }).check();
  await page.getByRole("button", { name: "Add question" }).click();
  await page
    .getByLabel("Question", { exact: true })
    .nth(1)
    .fill("What is 3 + 3?");
  for (const [i, value] of ["6", "7", "8", "9"].entries())
    await page
      .getByRole("textbox", { name: `Question 2, option ${i + 1}` })
      .fill(value);
  await page.getByRole("button", { name: "Publish quiz" }).click();
  await expect(
    page.getByRole("heading", { name: "A curious little quiz" }),
  ).toBeVisible();
  const code = await page.locator(".referral strong").innerText();
  await page.getByRole("button", { name: "Timer settings" }).click();
  await expect(page.getByLabel("Seconds per question")).toHaveValue("120");
  await page.getByLabel("Seconds per question").fill("180");
  await page.getByRole("button", { name: "Save timer" }).click();
  await expect(page.getByText("180 seconds per question")).toBeVisible();
  await page.screenshot({
    path: "test-results/admin-dashboard.png",
    fullPage: true,
  });
  const studentContext = await browser.newContext();
  const student = await studentContext.newPage();
  await student.goto("http://127.0.0.1:5174");
  await student
    .getByRole("button", { name: "Create account", exact: true })
    .click();
  await student.getByLabel("Full name").fill("Alex Morgan");
  await student.getByLabel("Email address").fill("alex@example.com");
  await student
    .getByLabel("Password", { exact: true })
    .fill("test-student-password");
  await student.getByRole("button", { name: "Create student account" }).click();
  await expect(
    student.getByRole("heading", { name: "Hello, Alex." }),
  ).toBeVisible();
  await student
    .getByRole("button", { name: "Join a quiz", exact: true })
    .click();
  await student.getByLabel("Referral code").fill(code);
  await student.getByRole("button", { name: "Join quiz", exact: true }).click();
  await expect(
    student.getByRole("heading", { name: "What is 2 + 2?" }),
  ).toBeVisible();
  await student.getByRole("radio", { name: "B 4" }).check();
  await expect(student.getByRole("timer")).toBeVisible();
  await expect(
    student.getByText("Answers saved as you go", { exact: false }),
  ).toBeVisible();
  const joinedQuizzes = await (
    await student.request.get("/api/student/quizzes")
  ).json();
  const timedPath = "/api/student/quizzes/" + joinedQuizzes[0].id;
  const initialAttempt = await (await student.request.get(timedPath)).json();
  await student.reload();
  await student.getByRole("button", { name: "Start quiz" }).click();
  await expect(student.getByRole("radio", { name: "B 4" })).toBeChecked();
  expect((await (await student.request.get(timedPath)).json()).expiresAt).toBe(
    initialAttempt.expiresAt,
  );
  await expect(student.locator(".quiz-watermark")).toContainText("Alex Morgan");
  expect(
    await student
      .locator(".protected-quiz")
      .evaluate((element) => getComputedStyle(element).userSelect),
  ).toBe("none");
  const blockedEvents = await student.evaluate(() =>
    ["copy", "cut", "paste", "contextmenu", "dragstart"].map((type) => {
      const event = new Event(type, { bubbles: true, cancelable: true });
      document.querySelector(".answer-card")!.dispatchEvent(event);
      return event.defaultPrevented;
    }),
  );
  expect(blockedEvents).toEqual([true, true, true, true, true]);
  await student.keyboard.press("Control+c");
  await expect(student.getByRole("status")).toContainText(
    "Please answer independently",
  );
  await student.emulateMedia({ media: "print" });
  await expect(
    student.getByRole("heading", { name: "What is 2 + 2?" }),
  ).toBeHidden();
  await student.emulateMedia({ media: "screen" });
  // Standard keyboard navigation and answer selection still work.
  await student.getByRole("radio", { name: "B 4" }).focus();
  await student.keyboard.press("ArrowDown");
  await expect(student.getByRole("radio", { name: "C 5" })).toBeChecked();
  await student.keyboard.press("ArrowUp");
  await expect(student.getByRole("radio", { name: "B 4" })).toBeChecked();
  await expect(
    student.getByRole("heading", { name: "What is 3 + 3?" }),
  ).toHaveCount(0);
  await student.getByRole("button", { name: "Next question" }).click();
  await expect(
    student.getByRole("heading", { name: "What is 2 + 2?" }),
  ).toHaveCount(0);
  await expect(
    student.getByRole("heading", { name: "What is 3 + 3?" }),
  ).toBeVisible();
  await expect(student.locator(".answer-card")).toHaveCount(1);
  await student.getByRole("radio", { name: "A 6" }).check();
  await student.getByRole("button", { name: "Submit quiz" }).click();
  await student.getByRole("button", { name: "Yes, submit" }).click();
  await expect(
    student.getByRole("heading", { name: "That’s a wrap." }),
  ).toBeVisible();
  await expect(student.getByText("100% correct")).toBeVisible();
  expect(
    await student.evaluate(() => {
      const event = new Event("copy", { bubbles: true, cancelable: true });
      document.dispatchEvent(event);
      return event.defaultPrevented;
    }),
  ).toBe(false);
  await student.getByRole("button", { name: "Back to my quizzes" }).click();
  await expect(
    student.getByRole("button", { name: "View result" }),
  ).toBeVisible();
  await student.setViewportSize({ width: 390, height: 844 });
  expect(
    await student.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
  await student.screenshot({
    path: "test-results/student-mobile.png",
    fullPage: true,
  });
  await page.getByRole("button", { name: "View responses" }).click();
  await page.getByRole("button", { name: /Alex Morgan/ }).click();
  await expect(page.getByText("Student answer: 4")).toBeVisible();
  await expect(page.getByText("Correct answer: 4")).toBeVisible();
  await student.getByRole("button", { name: "Sign out" }).click();
  await expect(student.getByLabel("Email address")).toBeVisible();
  await studentContext.close();
});

test("expired question advances to a fresh timer without exposing future questions", async ({
  page,
}) => {
  test.setTimeout(90000);
  await page.request.post("/api/auth/login", {
    data: { email: "teacher@example.com", password: "test-teacher-password" },
  });
  const response = await page.request.post("/api/admin/quizzes", {
    data: {
      title: "One minute challenge",
      description: "Automatic expiry test",
      timeLimitSeconds: 60,
      questions: [
        { prompt: "What is 2 + 2?", options: ["4", "5"], correctIndex: 0 },
        { prompt: "What is 3 + 3?", options: ["6", "7"], correctIndex: 0 },
      ],
    },
  });
  expect(response.status()).toBe(201);
  const quiz = await response.json();
  await page.request.post("/api/auth/logout");
  await page.request.post("/api/auth/register", {
    data: {
      name: "Timer Student",
      email: "expiry@example.com",
      password: "test-student-password",
    },
  });
  await page.goto("/");
  await page.getByRole("button", { name: "Join a quiz", exact: true }).click();
  await page.getByLabel("Referral code").fill(quiz.code);
  await page.getByRole("button", { name: "Join quiz", exact: true }).click();
  await expect(page.getByRole("timer")).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "What is 3 + 3?" }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("heading", { name: "What is 3 + 3?" }),
  ).toBeVisible({ timeout: 70000 });
  await expect(
    page.getByRole("heading", { name: "What is 2 + 2?" }),
  ).toHaveCount(0);
  await expect(page.getByRole("timer")).toHaveText(/00:(5\d|60)/);
  await page.getByRole("radio", { name: "A 6" }).check();
  await page.getByRole("button", { name: "Submit quiz" }).click();
  await page.getByRole("button", { name: "Yes, submit" }).click();
  await expect(
    page.getByRole("heading", { name: "That’s a wrap." }),
  ).toBeVisible({ timeout: 70000 });
  await expect(page.getByText("50% correct")).toBeVisible();
});
