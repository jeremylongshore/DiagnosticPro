import questions from "../content/repairQuestions.json";
import { metadataForPath } from "./routeMetadata";

export { questions };
export const questionsPath = "/questions/";
export const guideTitle = "Car repair questions to ask your mechanic";
export const guideDescription = "Find out what to ask about test results, repair estimates and maintenance before authorizing work on your car.";
export function questionForPath(path: string) {
  return questions.find(q => path.replace(/\/$/, "") === questionsPath + q.slug);
}

export function questionMetadata(path: string) {
  const q = questionForPath(path);
  if (!q && path.replace(/\/$/, "") !== "/questions") return metadataForPath(path);
  return {
    title: (q?.question ?? guideTitle) + " | DiagnosticPro",
    description: q?.answer ?? guideDescription,
    canonicalPath: questionsPath + (q ? q.slug + "/" : ""),
    robots: "index,follow",
  };
}
