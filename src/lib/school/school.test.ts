import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createDemoUser, useTempDb } from "@/test/fixtures";
import { sql } from "drizzle-orm";
import { db, getUser, updateUser } from "@/lib/db";
import { COSTS } from "@/lib/plans";
import {
  LESSONS,
  MODULES,
  getLesson,
  neighbours,
  orderedLessons,
  scoreQuiz,
} from "./curriculum";
import {
  coachCachedContext,
  historyForModel,
  matchLessons,
  mockCoachReply,
  moneyMaths,
  ownerContextText,
  rupeeAmounts,
  HISTORY_FOR_MODEL,
} from "./coach";
import { getSchool, hydrateSchoolState, MAX_STORED_MESSAGES, updateSchool, type CoachMessage } from "./store";
import {
  clearCoachChat,
  coachTurn,
  exerciseOwnerNote,
  markExerciseDone,
  markLessonRead,
  saveQuizAttempt,
} from "./service";

const countWords = (s: string) => s.split(/\s+/).filter(Boolean).length;

// ---------- curriculum completeness ----------

describe("curriculum", () => {
  it("has 10–15 lessons across 3–4 modules", () => {
    expect(LESSONS.length).toBeGreaterThanOrEqual(10);
    expect(LESSONS.length).toBeLessThanOrEqual(15);
    expect(MODULES.length).toBeGreaterThanOrEqual(3);
    expect(MODULES.length).toBeLessThanOrEqual(4);
  });

  it("every lesson belongs to exactly one module and every module lesson exists", () => {
    const listed = MODULES.flatMap((m) => m.lessonIds);
    expect(new Set(listed).size).toBe(listed.length);
    expect([...listed].sort()).toEqual(LESSONS.map((l) => l.id).sort());
    for (const m of MODULES) {
      for (const id of m.lessonIds) expect(getLesson(id)?.moduleId).toBe(m.id);
    }
  });

  it("ids are unique, URL-safe and don't clash with the /school/coach route", () => {
    const ids = LESSONS.map((l) => l.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect(id).toMatch(/^[a-z0-9-]+$/);
    expect(ids).not.toContain("coach");
  });

  it.each(LESSONS.map((l) => [l.id, l] as const))("lesson %s is complete", (_id, l) => {
    expect(l.title.length).toBeGreaterThan(5);
    expect(l.hook.length).toBeGreaterThan(10);
    expect(l.framework.length).toBeGreaterThan(3);
    expect(l.taughtIn.length).toBeGreaterThan(20);
    expect(l.minutes).toBeGreaterThanOrEqual(5);
    expect(l.minutes).toBeLessThanOrEqual(8);

    // The idea in plain words, and a whole lesson that fits ~5–8 minutes
    // (see the words-a-minute check below).
    const ideaWords = countWords(l.idea.join(" "));
    expect(ideaWords).toBeGreaterThan(100);
    expect(ideaWords).toBeLessThan(500);
    const total = countWords(
      [
        ...l.idea,
        ...l.keyPoints,
        l.example.story,
        l.example.lesson,
        ...l.exercise.steps,
        ...l.quiz.flatMap((q) => [q.q, ...q.options, q.why]),
      ].join(" "),
    );
    expect(total).toBeGreaterThan(330);
    expect(total).toBeLessThan(1300);
    // Many owners read English as a second language and work the quiz sums: ~40–150 words a minute.
    expect(total / l.minutes).toBeGreaterThan(40);
    expect(total / l.minutes).toBeLessThan(150);
    expect(l.keyPoints.length).toBeGreaterThanOrEqual(3);

    // A real example with sources and a fact status.
    expect(l.example.brand.length).toBeGreaterThan(1);
    expect(l.example.story.length).toBeGreaterThan(40);
    expect(l.example.lesson.length).toBeGreaterThan(20);
    expect(["verified", "approx", "unverified", "opinion"]).toContain(l.example.status);
    expect(l.example.sources.length).toBeGreaterThanOrEqual(1);

    // A do-this-week exercise the agent can pick up.
    expect(l.exercise.steps.length).toBeGreaterThanOrEqual(4);
    expect(l.exercise.time).toBeTruthy();
    expect(l.exercise.cost).toMatch(/₹/);
    expect(l.exercise.agentBrief.length).toBeGreaterThan(40);

    // A short self-check quiz with valid answers.
    expect(l.quiz.length).toBeGreaterThanOrEqual(3);
    for (const q of l.quiz) {
      expect(q.options.length).toBeGreaterThanOrEqual(3);
      expect(Number.isInteger(q.answer)).toBe(true);
      expect(q.answer).toBeGreaterThanOrEqual(0);
      expect(q.answer).toBeLessThan(q.options.length);
      expect(new Set(q.options).size).toBe(q.options.length);
      expect(q.why.length).toBeGreaterThan(10);
    }

    // Free go-deeper links, all https.
    expect(l.goDeeper.length).toBeGreaterThanOrEqual(2);
    for (const s of [...l.goDeeper, ...l.example.sources]) {
      expect(s.url).toMatch(/^https:\/\/[^\s]+$/);
      expect(s.title.length).toBeGreaterThan(3);
      expect(s.publisher.length).toBeGreaterThan(1);
    }

    expect(l.keywords.length).toBeGreaterThanOrEqual(3);
    for (const k of l.keywords) expect(k).toBe(k.toLowerCase());
  });

  it("each lesson links at least one business-school or open-course source", () => {
    const school = /ocw\.mit\.edu|iimb|nptel|swayam|coursera|hbs\.edu|wharton|kellogg|stanford|bain\.com/;
    for (const l of LESSONS) {
      expect(l.goDeeper.some((s) => school.test(s.url)), l.id).toBe(true);
    }
  });

  it("does not answer every quiz with the same option index", () => {
    const answers = new Set(LESSONS.flatMap((l) => l.quiz.map((q) => q.answer)));
    expect(answers.size).toBeGreaterThan(1);
  });

  it("orders lessons by module and links neighbours", () => {
    const list = orderedLessons();
    expect(list.map((l) => l.id)).toEqual(MODULES.flatMap((m) => m.lessonIds));
    expect(neighbours(list[0].id).prev).toBeUndefined();
    expect(neighbours(list[0].id).next?.id).toBe(list[1].id);
    expect(neighbours(list[list.length - 1].id).next).toBeUndefined();
  });

  it("scores quizzes", () => {
    const l = LESSONS[0];
    expect(scoreQuiz(l, l.quiz.map((q) => q.answer))).toEqual({ score: l.quiz.length, total: l.quiz.length });
    expect(scoreQuiz(l, l.quiz.map((q) => (q.answer + 1) % q.options.length)).score).toBe(0);
  });
});

// ---------- mock coach ----------

describe("mock coach", () => {
  beforeEach(() => {
    useTempDb();
  });

  it("matches messages to the right lessons", () => {
    expect(matchLessons("Should I give 20% discount for Diwali?")[0].id).toBe("pricing-psychology");
    expect(matchLessons("my reels get views but no orders")[0].id).toBe("buyer-journey");
    expect(matchLessons("how do I get people to refer friends on whatsapp")[0].id).toBe("word-of-mouth");
    expect(matchLessons("how to get repeat customers")[0].id).toBe("retention-ltv");
    expect(matchLessons("asdfgh")).toEqual([]);
    // The coach page's starter prompts must land on the right lesson.
    expect(matchLessons("Should I give 20% off for Diwali?")[0].id).toBe("pricing-psychology");
    expect(matchLessons("Who should my customer be in Pune?")[0].id).toBe("stp");
    expect(matchLessons("How do I get my first 50 repeat customers?")[0].id).toBe("retention-ltv");
    expect(matchLessons("My Reels get views but no orders. Why?")[0].id).toBe("buyer-journey");
    // Short keywords match whole words only ("off" is not inside "coffee").
    expect(matchLessons("coffee").map((l) => l.id)).not.toContain("pricing-psychology");
  });

  it("reads rupee amounts and does the money maths", () => {
    expect(rupeeAmounts("I sell at ₹400 and it costs Rs 250, maybe 1,200 rupees")).toEqual([400, 250, 1200]);
    expect(moneyMaths("price ₹400, my cost is ₹250", "unit-economics")).toContain("₹150");
    expect(moneyMaths("20% off on ₹500 box?", "pricing-psychology")).toContain("₹400");
    expect(moneyMaths("hello", "stp")).toBeNull();
  });

  it("gives a personalised, framework-based reply with next steps", async () => {
    const user = await createDemoUser();
    const r = mockCoachReply({ message: "Should I give 20% off on my ₹300 masala for Diwali?", user });
    expect(r.lessonIds[0]).toBe("pricing-psychology");
    expect(r.reply).toContain("Simran");
    expect(r.reply).toContain("₹240"); // 20% off ₹300
    expect(r.reply).toMatch(/challenge/i);
    expect(r.nextSteps.length).toBeGreaterThanOrEqual(3);
  });

  it("greets, thanks, and keeps the topic on vague follow-ups", async () => {
    const user = await createDemoUser();
    const hi = mockCoachReply({ message: "Namaste", user });
    expect(hi.lessonIds).toEqual([]);
    expect(hi.reply).toContain("Marketing Coach");

    const first = mockCoachReply({ message: "how do I get repeat customers?", user });
    const history: CoachMessage[] = [
      { id: "1", role: "user", text: "how do I get repeat customers?", at: "" },
      { id: "2", role: "coach", text: first.reply, at: "", lessonIds: first.lessonIds, nextSteps: first.nextSteps },
    ];
    const follow = mockCoachReply({ message: "hmm and then?", user, history });
    expect(follow.lessonIds[0]).toBe("retention-ltv");
    // Second time on the same topic uses a different challenge.
    expect(follow.reply).not.toBe(first.reply);
  });

  it("uses the lesson the owner came from when the message has no keywords", async () => {
    const user = await createDemoUser();
    const r = mockCoachReply({ message: "hmm, not sure", user, lessonId: "brand-memory" });
    expect(r.lessonIds[0]).toBe("brand-memory");
  });

  it("knows the owner's profile and brand kit for live mode", async () => {
    const user = await createDemoUser();
    const ctx = ownerContextText(user);
    expect(ctx).toContain("Simran's Masale");
    expect(ctx).toContain("Ludhiana");
    expect(ctx).toContain("USP:");
    expect(ctx).toContain("Brand kit colours:");
    const cached = coachCachedContext();
    for (const l of LESSONS) expect(cached).toContain(`LESSON ${l.id}`);
    // Stable across calls so prompt caching can reuse it.
    expect(coachCachedContext()).toBe(cached);
    expect(cached).not.toContain("Simran");
  });

  it("builds model history that starts with a user turn and is capped", () => {
    const chat: CoachMessage[] = [];
    chat.push({ id: "c0", role: "coach", text: "stray", at: "" });
    for (let i = 0; i < 30; i++) {
      chat.push({ id: `u${i}`, role: "user", text: `q${i}`, at: "" });
      chat.push({ id: `c${i + 1}`, role: "coach", text: `a${i}`, at: "", nextSteps: ["do x"] });
    }
    const h = historyForModel(chat);
    expect(h.length).toBeLessThanOrEqual(HISTORY_FOR_MODEL);
    expect(h[0].role).toBe("user");
    expect(h[h.length - 1].content).toContain("Next steps:");
    expect(historyForModel([{ id: "x", role: "coach", text: "hi", at: "" }])).toEqual([]);
  });
});

// ---------- service: credits, storage, progress ----------

describe("school service", () => {
  const realFetch = globalThis.fetch;
  beforeEach(() => {
    useTempDb();
    delete process.env.ANTHROPIC_API_KEY;
    // Mock mode must never touch the network.
    globalThis.fetch = vi.fn(() => {
      throw new Error("network call in mock mode");
    }) as unknown as typeof fetch;
  });
  afterEach(() => {
    globalThis.fetch = realFetch;
  });

  it("charges credits per coach message and stores both sides of the chat", async () => {
    const user = await createDemoUser();
    const chat = await coachTurn(user.id, "  Should I sell on Amazon or only WhatsApp?  ");
    expect(chat).toHaveLength(2);
    expect(chat[0]).toMatchObject({ role: "user", text: "Should I sell on Amazon or only WhatsApp?" });
    expect(chat[1].role).toBe("coach");
    expect(chat[1].by).toBe("mock");
    expect(chat[1].nextSteps?.length).toBeGreaterThan(0);

    const after = await getUser(user.id);
    expect(after!.credits).toBe(user.credits - COSTS.coachMessage);
    expect(after!.ledger[0]).toMatchObject({ action: "coachMessage", credits: -COSTS.coachMessage });

    await coachTurn(user.id, "and what price?");
    expect((await getSchool(user.id)).chat).toHaveLength(4);
    expect(globalThis.fetch).not.toHaveBeenCalled();
  });

  it("keeps chat data in its own school_state row", async () => {
    const user = await createDemoUser();
    await coachTurn(user.id, "hello there coach, who is my customer?");
    const r = (await (await db()).execute(
      sql`SELECT progress, chat FROM school_state WHERE business_id = ${user.id}`,
    )) as unknown as { rows: { progress: unknown; chat: CoachMessage[] }[] };
    expect(r.rows).toHaveLength(1);
    expect(r.rows[0].chat).toHaveLength(2);
    expect(await getUser(user.id)).not.toHaveProperty("school");
  });

  it("refuses empty messages and users without credits", async () => {
    const user = await createDemoUser();
    await expect(coachTurn(user.id, "   ")).rejects.toThrow(/Type a message/);
    await updateUser(user.id, { credits: 0 });
    await expect(coachTurn(user.id, "pricing help?")).rejects.toThrow(/credits/);
    expect((await getSchool(user.id)).chat).toHaveLength(0);
  });

  it("clears the chat", async () => {
    const user = await createDemoUser();
    await coachTurn(user.id, "help with my brand logo");
    await clearCoachChat(user.id);
    expect((await getSchool(user.id)).chat).toEqual([]);
  });

  it("caps stored history", async () => {
    const user = await createDemoUser();
    await updateSchool(user.id, (s) => {
      for (let i = 0; i < MAX_STORED_MESSAGES + 20; i++) s.chat.push({ id: `${i}`, role: "user", text: `${i}`, at: "" });
    });
    const s = await getSchool(user.id);
    expect(s.chat).toHaveLength(MAX_STORED_MESSAGES);
    expect(s.chat[s.chat.length - 1].text).toBe(`${MAX_STORED_MESSAGES + 19}`);
  });

  it("tracks progress: read, quiz (best score kept), exercise", async () => {
    const user = await createDemoUser();
    const l = LESSONS[0];
    await markLessonRead(user.id, l.id);
    expect((await getSchool(user.id)).progress[l.id].readAt).toBeTruthy();

    const right = l.quiz.map((q) => q.answer);
    const wrong = l.quiz.map((q) => (q.answer + 1) % q.options.length);
    expect(await saveQuizAttempt(user.id, l.id, right)).toEqual({ score: l.quiz.length, total: l.quiz.length });
    await saveQuizAttempt(user.id, l.id, wrong);
    expect((await getSchool(user.id)).progress[l.id].quiz?.score).toBe(l.quiz.length);
    await expect(saveQuizAttempt(user.id, l.id, [0])).rejects.toThrow(/every question/);
    await expect(markLessonRead(user.id, "nope")).rejects.toThrow(/Unknown lesson/);

    await markExerciseDone(user.id, l.id, true);
    expect((await getSchool(user.id)).progress[l.id].exerciseDoneAt).toBeTruthy();
    await markExerciseDone(user.id, l.id, false);
    expect((await getSchool(user.id)).progress[l.id].exerciseDoneAt).toBeUndefined();
  });

  it("hydrates missing or broken state safely", () => {
    expect(hydrateSchoolState(undefined)).toEqual({ version: 1, progress: {}, chat: [] });
    expect(hydrateSchoolState({ chat: "bad" as unknown as CoachMessage[] }).chat).toEqual([]);
  });

  it("writes an owner note the campaign planner can read", () => {
    for (const l of LESSONS) {
      const note = exerciseOwnerNote(l.id)!;
      expect(note.startsWith("Build it around: ")).toBe(true);
      // The planner splits title and detail on the first full stop.
      const title = note.slice("Build it around: ".length).split(".")[0];
      expect(title).toBe(l.exercise.title.replace(/[.]/g, "").trim());
    }
    expect(exerciseOwnerNote("missing")).toBeNull();
  });
});
