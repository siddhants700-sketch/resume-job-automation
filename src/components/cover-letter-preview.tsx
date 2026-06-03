import type { CoverLetterContent } from "@/lib/cover-letter";

export function CoverLetterPreview({ content }: { content: CoverLetterContent }) {
  const senderLines = [content.contact.location, content.contact.phone, content.contact.email, content.contact.linkedin_url].filter(Boolean);

  return (
    <article className="rounded-lg border border-line bg-white px-6 py-6 font-serif text-[13px] leading-[1.42] text-black shadow-sm sm:px-10">
      <div className="space-y-0.5">
        {senderLines.map((line) => (
          <p key={String(line)}>{line}</p>
        ))}
      </div>
      <p className="mt-5">{content.date}</p>
      <div className="mt-5 space-y-0.5">
        <p>{content.recipient.name}</p>
        <p>{content.recipient.company}</p>
        <p>{content.recipient.teamOrRole}</p>
        {content.recipient.location ? <p>{content.recipient.location}</p> : null}
      </div>
      <p className="mt-5">{content.greeting}</p>
      <div className="mt-5 space-y-4">
        {content.paragraphs.map((paragraph) => (
          <p key={paragraph}>{paragraph}</p>
        ))}
      </div>
      <p className="mt-5">{content.closing}</p>
      <p className="mt-5">{content.signature}</p>
    </article>
  );
}
