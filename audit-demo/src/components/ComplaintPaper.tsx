import type { ReactNode } from "react";
import * as api from "../api";
import { useCabinet } from "../context";
import { dateText, idLabel, stampText } from "../format";
import { appealWords, objectionPaper } from "../audit/appealWords";
import { isObjection } from "../audit/appeals";
import { dictionaries } from "../i18n";
import { Icon } from "../icons";
import type { ComplaintContent, ComplaintPoint, SubmittedComplaint } from "../types";

/** Печатная форма жалобы по макетам постановки. Язык формы — язык жалобы, а не интерфейса.
 *  До подачи номер и дата жалобы выводятся незаполненными реквизитами. */
export function ComplaintPaper({ content, submitted }: { content: ComplaintContent; submitted?: SubmittedComplaint }) {
  const { lang, applicant, target, grounds, postalAddress, leader, leaderPosition, other } = content;
  const k = appealWords(dictionaries[lang].complaint, lang, target.kind);
  const filedOn = submitted ? dateText(submitted.submittedAt, lang) : "________";
  const requisites = k.documentNumber(target.number, target.issuedOn ? dateText(target.issuedOn, lang) : "________");
  const subject = lang === "kk" ? `${requisites} ${k.documentSubject[target.kind]}` : `${k.documentSubject[target.kind]} ${requisites}`;
  return (
    <article className="complaint-paper" lang={lang}>
      <header className="complaint-letter-header"><p><strong>{k.letterTo}</strong></p></header>
      <h2>{k.reportNumber(submitted?.number || "________", filedOn)}</h2>
      <p className="complaint-paper-subject">{subject}</p>
      {target.relatedAct && (
        <p className="complaint-paper-related">
          {k.linkedAct}{" "}
          {k.documentNumber(target.relatedAct.number, target.relatedAct.issuedOn ? dateText(target.relatedAct.issuedOn, lang) : "________")}
        </p>
      )}
      <section>
        <h3>1. {k.printApplicant}</h3>
        <p>{applicant.name}, {idLabel(applicant, lang)}: {applicant.id}, {k.address}: {postalAddress || "—"}</p>
      </section>
      <section>
        <h3>2. {k.printRecipient}</h3>
        <p>{k.commission}</p>
      </section>
      <section>
        <h3>3. {k.printIssuer}</h3>
        <p>{target.issuer}</p>
      </section>
      <section>
        <h3>4. {k.grounds}</h3>
        {grounds.map(({ point, circumstances, attachments }, index) => (
          <div className="complaint-paper-ground" key={point?.id ?? index}>
            <h4>{point ? k.pointLabel(point) : k.point}{point?.title && ` — ${point.title}`}</h4>
            <p className="complaint-paper-text">{circumstances || "—"}</p>
            <p className="complaint-paper-attachment-title"><strong>{k.attachments}:</strong></p>
            {attachments.length ? (
              <ul>
                {attachments.map((file) => (
                  <li key={file.id}>
                    {submitted ? <a href={api.complaintFileUrl(file.id)} download={file.filename}>{file.filename}</a> : file.filename}
                  </li>
                ))}
              </ul>
            ) : <p>—</p>}
          </div>
        ))}
      </section>
      {other.trim() && (
        <section>
          <h3>5. {k.other}</h3>
          <p className="complaint-paper-text">{other}</p>
        </section>
      )}
      <footer className="complaint-paper-signature">
        <strong>{leaderPosition || "____________________"}</strong>
        <strong>{leader || "____________________"}</strong>
        {submitted?.signature && (
          <p>{k.signed} · {submitted.signature.actor} · {stampText(submitted.signature.at, lang)}</p>
        )}
      </footer>
    </article>
  );
}

/** Печатная форма возражения (рисунки 1 и 2). Файлы указаны один раз, в разделе 5. */
function ObjectionPaper({ content, submitted }: { content: ComplaintContent; submitted?: SubmittedComplaint }) {
  const { lang, applicant, target, grounds } = content;
  const p = objectionPaper[lang];
  const k = appealWords(dictionaries[lang].complaint, lang, target.kind);
  const line = "____________________";
  const attached = grounds.filter(({ attachments }) => attachments.length);
  const heading = (point: ComplaintPoint | null) =>
    point?.kind === "violation" ? p.violation(point.number, point.section ?? "") : p.point(point?.number ?? "____");
  const filesOf = (point: ComplaintPoint | null) =>
    point?.kind === "violation" ? p.filesOfViolation(point.number) : p.filesOf(point?.number ?? "____");
  return (
    <article className="complaint-paper" lang={lang}>
      <header className="complaint-letter-header">
        <p>{p.to}</p>
        <p><strong>{p.copy}</strong> {target.issuer}</p>
        <p>{content.place || line}</p>
        <p>{submitted ? p.filed(dateText(submitted.submittedAt, lang)) : line}</p>
      </header>
      <h2>{p.title}</h2>
      <p className="complaint-paper-related">{p.subject(target.number, target.issuedOn ? dateText(target.issuedOn, lang) : "________")}</p>
      <section><h3>1. {p.applicant}</h3><p>{applicant.name}, {content.postalAddress || line}</p></section>
      <section><h3>2. {p.bin}</h3><p>{applicant.id}</p></section>
      <section><h3>3. {p.issuer}</h3><p>{target.issuer}</p></section>
      <section>
        <h3>4. {p.grounds}</h3>
        {grounds.map(({ point, circumstances }, index) => (
          <div className="complaint-paper-ground" key={point?.id ?? index}>
            <h4>{heading(point)} {point?.title}</h4>
            <p className="complaint-paper-text">{circumstances || line}</p>
          </div>
        ))}
      </section>
      <section>
        <h3>5. {p.files}</h3>
        {attached.length ? attached.map(({ point, attachments }, index) => (
          <div className="complaint-paper-ground" key={point?.id ?? index}>
            <h4>{filesOf(point)}</h4>
            <ul>
              {attachments.map((file) => (
                <li key={file.id}>
                  {submitted ? <a href={api.complaintFileUrl(file.id)} download={file.filename}>{file.filename}</a> : file.filename}
                </li>
              ))}
            </ul>
          </div>
        )) : <p>—</p>}
      </section>
      <section>
        <h3>{p.leader}</h3>
        <p>
          {content.leaderPosition || line}, {content.leader || line},{" "}
          {submitted ? `${k.signed} · ${stampText(submitted.signature.at, lang)}` : line}
        </p>
      </section>
    </article>
  );
}

/** Вкладка «Печатная форма»: бумага и «Печать / PDF». В печать уходит только сама форма. */
export function ComplaintPreview({ content, submitted, actions }:
  { content: ComplaintContent; submitted?: SubmittedComplaint; actions?: ReactNode }) {
  const { t } = useCabinet();
  return (
    <section className="panel complaint-preview">
      <div className="panel-heading complaint-screen complaint-preview-heading">
        <h2>{t.complaint.paper}</h2>
        <div className="actions">
          {actions}
          <button className="button outline" type="button" onClick={() => window.print()}>
            <Icon name="print" size={16} />{t.complaint.print}
          </button>
        </div>
      </div>
      <div className="pdf-pane complaint-print-area">
        {isObjection(content.target) ? <ObjectionPaper content={content} submitted={submitted} />
          : <ComplaintPaper content={content} submitted={submitted} />}
      </div>
    </section>
  );
}
