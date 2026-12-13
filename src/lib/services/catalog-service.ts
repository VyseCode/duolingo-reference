import { connectDB } from "../db";
import { Course, Lesson, LessonProgress, Unit } from "../models";
import { escapeRegex } from "../pagination";
import { notFound } from "../errors";

export interface CourseView {
  id: string; slug: string; name: string; nativeName: string;
  flagBadge: string; flagColor: string; description: string; learners: number;
  unitCount: number; lessonCount: number;
}

export async function listCourses(q?: string): Promise<CourseView[]> {
  await connectDB();
  const filter: Record<string, unknown> = {};
  if (q && q.trim().length >= 2) {
    const rx = new RegExp(escapeRegex(q.trim().slice(0, 100)), "i");
    filter.$or = [{ name: rx }, { nativeName: rx }, { slug: rx }];
  }
  const courses = await Course.find(filter).sort({ name: 1 }).lean();
  if (courses.length === 0) return [];
  const ids = courses.map((c) => c._id);
  const [units, lessons] = await Promise.all([
    Unit.find({ courseId: { $in: ids } }).select("courseId").lean(),
    Lesson.find({ courseId: { $in: ids } }).select("courseId").lean(),
  ]);
  const unitCounts = new Map<string, number>();
  const lessonCounts = new Map<string, number>();
  for (const u of units) unitCounts.set(String(u.courseId), (unitCounts.get(String(u.courseId)) ?? 0) + 1);
  for (const l of lessons) lessonCounts.set(String(l.courseId), (lessonCounts.get(String(l.courseId)) ?? 0) + 1);
  return courses.map((c) => ({
    id: String(c._id), slug: c.slug, name: c.name, nativeName: c.nativeName,
    flagBadge: c.flagBadge, flagColor: c.flagColor, description: c.description, learners: c.learners,
    unitCount: unitCounts.get(String(c._id)) ?? 0, lessonCount: lessonCounts.get(String(c._id)) ?? 0,
  }));
}

export interface PathLesson { id: string; title: string; order: number; state: "completed" | "current" | "locked"; crownLevel: number }
export interface PathUnit { id: string; title: string; guideText: string; color: string; order: number; lessons: PathLesson[] }
export interface PathView { course: CourseView; units: PathUnit[]; completedCount: number; totalLessons: number }

export async function getLearningPath(userId: string, courseId: string): Promise<PathView> {
  await connectDB();
  const course = await Course.findById(courseId).lean();
  if (!course) throw notFound("Course not found");
  const units = await Unit.find({ courseId: course._id }).sort({ order: 1 }).lean();
  const unitIds = units.map((u) => u._id);
  const lessons = await Lesson.find({ unitId: { $in: unitIds } }).sort({ order: 1 }).lean();
  const progress = await LessonProgress.find({ userId, lessonId: { $in: lessons.map((l) => l._id) } }).lean();
  const progMap = new Map(progress.map((p) => [String(p.lessonId), p]));
  const byUnit = new Map<string, typeof lessons>();
  for (const l of lessons) {
    const arr = byUnit.get(String(l.unitId)) ?? [];
    arr.push(l);
    byUnit.set(String(l.unitId), arr);
  }
  let seenIncomplete = false;
  let completedCount = 0;
  const pathUnits: PathUnit[] = units.map((u) => {
    const ls = (byUnit.get(String(u._id)) ?? []).map((l) => {
      const p = progMap.get(String(l._id));
      const done = Boolean(p?.completed);
      if (done) completedCount += 1;
      let state: PathLesson["state"];
      if (done) state = "completed";
      else if (!seenIncomplete) { state = "current"; seenIncomplete = true; }
      else state = "locked";
      return { id: String(l._id), title: l.title, order: l.order, state, crownLevel: p?.crownLevel ?? 0 };
    });
    return { id: String(u._id), title: u.title, guideText: u.guideText, color: u.color, order: u.order, lessons: ls };
  });
  return {
    course: {
      id: String(course._id), slug: course.slug, name: course.name, nativeName: course.nativeName,
      flagBadge: course.flagBadge, flagColor: course.flagColor, description: course.description, learners: course.learners,
      unitCount: units.length, lessonCount: lessons.length,
    },
    units: pathUnits,
    completedCount,
    totalLessons: lessons.length,
  };
}
