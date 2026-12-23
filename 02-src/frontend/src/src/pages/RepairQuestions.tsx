import { useLocation } from "react-router-dom";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import { guideDescription, guideTitle, questionForPath, questions, questionsPath } from "@/lib/repairQuestions";
import NotFound from "./NotFound";

type Question = (typeof questions)[number];

function QuestionList({ items }: { items: Question[] }) {
  return <ul className="divide-y border-y">
    {items.map(q => <li key={q.slug}>
      <a className="block py-3 underline underline-offset-4" href={questionsPath + q.slug + "/"}>{q.question}</a>
    </li>)}
  </ul>;
}

export default function RepairQuestions() {
  const { pathname } = useLocation();
  const q = questionForPath(pathname);
  if (!q && pathname.replace(/\/$/, "") !== "/questions") return <NotFound />;
  const topics = [...new Set(questions.map(item => item.topic))];
  return <>
    <Header showPartner={false} />
    <main className="mx-auto max-w-3xl px-5 py-12 leading-relaxed">
      {q ? <article>
        <nav aria-label="Breadcrumb" className="mb-5 text-sm">
          <a className="underline" href={questionsPath}>Car repair questions</a> / {q.topic}
        </nav>
        <h1 className="font-display text-3xl font-bold sm:text-4xl">{q.question}</h1>
        <p className="mt-5 text-lg">{q.answer}</p>
        <h2 className="mt-8 text-xl font-semibold">What to check</h2>
        <ol className="my-3 list-decimal space-y-2 pl-6">{q.steps.map(step => <li key={step}>{step}</li>)}</ol>
        <p className="my-4"><strong>What this means for you</strong> — {q.takeaway}</p>
        <p className="my-5">Read the reference from <a className="underline" href={q.referenceUrl}>{q.reference}</a>.
          {" "}<a className="underline" href={q.discussionUrl}>Original owner discussion on Car Talk</a>.</p>
        <p className="border-t pt-4 text-sm text-muted-foreground">By DiagnosticPro, intentsolutions.io LLC · Last reviewed <time dateTime={q.reviewed}>{q.reviewed}</time></p>
        <p className="mt-5"><a className="underline" href="/equipment/automotive#diagnostic-form" data-umami-event="question-report-click">Get a second opinion on your vehicle</a></p>
        <h2 className="mb-3 mt-10 text-xl font-semibold">Related questions</h2>
        <QuestionList items={questions.filter(item => q.related.includes(item.slug))} />
      </article> : <>
        <h1 className="font-display text-3xl font-bold sm:text-4xl">{guideTitle}</h1>
        <p className="my-5 text-lg">{guideDescription}</p>
        {topics.map(topic => <section key={topic}>
          <h2 className="mb-3 mt-8 text-xl font-semibold">{topic}</h2>
          <QuestionList items={questions.filter(item => item.topic === topic)} />
        </section>)}
      </>}
    </main>
    <Footer />
  </>;
}
