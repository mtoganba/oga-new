/** Возражения на аудиторский отчёт и жалобы на предписание: сроки, пункты, черновики, подача и учебное рассмотрение.
 *  Данные остаются в браузере. Правила — «Постановка возражения на аудиторский отчёт», разделы 2–8. */
import { dueOn, nextDay, openReview, closeReview } from './commission.ts';
import { acknowledge, addLog, blank, current, dispatch, lookup, uid, type AuditCase, type AuditDoc, type State } from './domain.ts';
import type {
  Cabinet, CabinetDocument, ComplaintDraft, ComplaintLang, ComplaintPayload, ComplaintPoint, ComplaintTarget, DocumentComplaint,
  FileRef, Inspection, SubmittedComplaint,
} from '../types';

export const OBJECTION_DAYS = 10, COMPLAINT_MONTHS = 6, REVIEW_DAYS = 20;
export const isObjection = (target: { kind: string }) => target.kind === 'report';
export const appealFormPath = (kind: string, caseId: string, documentId: string) =>
  `/checks/${caseId}/${kind === 'report' ? 'objection' : 'complaint'}/${documentId}`;

/** Ошибка с кодом, по которому форма находит нужное поле. */
const fail = (code: string, message: string): never => { throw Object.assign(new Error(message), { code }); };

export function addMonths(day: string, count: number) {
  const [y, m, d] = day.split('-').map(Number);
  const last = new Date(Date.UTC(y, m + count, 0)).getUTCDate();
  return new Date(Date.UTC(y, m - 1 + count, Math.min(d, last))).toISOString().slice(0, 10);
}
const localDate = (at: string) => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Almaty' }).format(new Date(at));

const eligible = (c: Inspection, d: CabinetDocument) =>
  (d.kind === 'report' && (c.source === 'vga' || c.source === 'sva')) || (d.kind === 'prescription' && c.source === 'vga');

/** Возражение: 10 рабочих дней со дня, следующего за поступлением отчёта. Жалоба: 6 месяцев со дня ознакомления. */
export function appealDeadline(c: Inspection, d: CabinetDocument): string | null {
  if (!eligible(c, d)) return null;
  if (d.kind === 'report') {
    const received = d.receivedAt ?? d.sentAt;
    return received ? dueOn(nextDay(localDate(received)), OBJECTION_DAYS) : null;
  }
  return d.receipt ? addMonths(localDate(d.receipt.at), COMPLAINT_MONTHS) : null;
}

// Содержание учебных отчётов. У настоящего отчёта пункты и нарушения приходят из модуля аудита вместе с документом.
interface ReportForm { findings: number; items: Record<ComplaintLang, string[]> }
const reportForms: Record<'vga' | 'sva', ReportForm> = {
  vga: { findings: 11, items: {
    ru: [
      'Наименование объекта государственного аудита', 'Тип внутреннего государственного аудита', 'Вид проверки',
      'Поручение на проведение аудиторского мероприятия', 'Внутренний государственный аудит проведен',
      'Цель, предмет внутреннего государственного аудита', 'Период, охваченный внутренним государственным аудитом',
      'Сроки проведения внутреннего государственного аудита', 'Должностные лица объекта государственного аудита',
      'Сведения о результатах предыдущего государственного аудита (контроля) и проверок',
      'Сведения о результатах проведенного внутреннего государственного аудита',
      'Оценка в области государственного аудита или деятельности объекта аудита на предмет соответствия выявленных результатов показателям государственного аудита',
      'Воспрепятствования в проведении внутреннего государственного аудита',
      'Меры, принятые в ходе внутреннего государственного аудита',
      'Уведомление о выявленных нарушениях субъектов предпринимательства и иных лиц (статья 37 Закона)',
    ],
    kk: [
      'Мемлекеттік аудит объектісінің атауы', 'Ішкі мемлекеттік аудит типі', 'Тексеру түрі',
      'Аудиторлық іс-шараны жүргізуге тапсырма', 'Ішкі мемлекеттік аудитті жүргізген',
      'Ішкі мемлекеттік аудиттің мақсаты, нысанасы', 'Ішкі мемлекеттік аудитпен қамтылған кезең',
      'Ішкі мемлекеттік аудит жүргізу мерзімдері', 'Мемлекеттік аудит объектісінің лауазымды адамдары',
      'Алдыңғы мемлекеттік аудит (бақылау) және тексерулер нәтижелері туралы мәліметтер',
      'Жүргізілген ішкі мемлекеттік аудит нәтижелері туралы мәліметтер',
      'Анықталған нәтижелердің мемлекеттік аудит көрсеткіштеріне сәйкестігі тұрғысынан мемлекеттік аудит саласындағы немесе аудит объектісінің қызметін бағалау',
      'Ішкі мемлекеттік аудит жүргізуге кедергі келтіру', 'Ішкі мемлекеттік аудит барысында қабылданған шаралар',
      'Кәсіпкерлік субъектілерін және өзге де тұлғаларды анықталған бұзушылықтар туралы хабардар ету (Заңның 37-бабы)',
    ],
  } },
  sva: { findings: 7, items: {
    ru: [
      'Мы провели аудит', 'Должностные лица объекта государственного аудита',
      'Ответственность руководства государственного органа (учреждения) за консолидированную финансовую отчетность',
      'Ответственность аудитора', 'Сведения о результатах предыдущего внутреннего государственного аудита',
      'Воспрепятствования в проведении внутреннего государственного аудита', 'Основание для выражения аудиторского мнения',
      'Мнение аудитора', 'Меры, принятые объектом в ходе государственного аудита',
    ],
    kk: [
      'Біз аудит жүргіздік', 'Мемлекеттік аудит объектісінің лауазымды адамдары',
      'Мемлекеттік орган (мекеме) басшылығының шоғырландырылған қаржылық есептілік үшін жауапкершілігі',
      'Аудитордың жауапкершілігі', 'Алдыңғы ішкі мемлекеттік аудит нәтижелері туралы мәліметтер',
      'Ішкі мемлекеттік аудит жүргізуге кедергі келтіру', 'Аудиторлық пікір білдіру үшін негіз', 'Аудитордың пікірі',
      'Мемлекеттік аудит барысында объект қабылдаған шаралар',
    ],
  } },
};
const violationDetails: Record<ComplaintLang, string>[] = [
  { ru: 'По данным учёта числится 12 единиц оборудования. По акту контрольного обмера фактически установлено 11 единиц. Стоимость одной единицы — 240 000 тенге.',
    kk: 'Есеп деректері бойынша 12 жабдық бірлігі тіркелген. Бақылау өлшемі актісі бойынша іс жүзінде 11 бірлік орнатылған. Бір бірліктің құны — 240 000 теңге.' },
  { ru: 'Акт сверки взаиморасчётов по договору № 14 не представлен. Остаток задолженности на отчётную дату не подтверждён.',
    kk: '№ 14 шарт бойынша өзара есеп айырысуларды салыстыру актісі ұсынылмаған. Есепті күнгі берешек қалдығы расталмаған.' },
];
const kkText: Record<string, string> = {
  'Расхождение в учёте оборудования на сумму 240 000 тенге': '240 000 теңге сомасында жабдық есебіндегі алшақтық',
  'Отсутствие подписанного акта сверки по договору № 14': '№ 14 шарт бойынша қол қойылған салыстыру актісінің болмауы',
  'Сверить данные инвентаризации и скорректировать учёт оборудования': 'Түгендеу деректерін салыстырып, жабдық есебін түзету',
  'Оформить акт сверки взаиморасчётов по договору № 14': '№ 14 шарт бойынша өзара есеп айырысуларды салыстыру актісін ресімдеу',
};
const inLang = (text: string, lang: ComplaintLang) => lang === 'kk' ? kkText[text] ?? text : text;

/** Все пункты отчёта и отдельно все его нарушения; у предписания — его пункты. */
export function appealPoints(c: AuditCase, d: CabinetDocument, lang: ComplaintLang): ComplaintPoint[] {
  if (d.kind === 'prescription')return d.points.map((p, i) => ({
    id: p.id, kind: 'prescription-point', number: String(i + 1), title: inLang(p.text, lang), detail: '', code: '',
  }));
  const form = reportForms[c.source === 'sva' ? 'sva' : 'vga'];
  return [
    ...form.items[lang].map((title, i): ComplaintPoint => ({
      id: 'report-item:' + (i + 1), kind: 'report-point', number: String(i + 1), title, detail: '', code: '',
    })),
    ...c.issues.map((title, i): ComplaintPoint => ({
      id: 'violation:' + (i + 1), kind: 'violation', number: String(i + 1), section: String(form.findings),
      title: inLang(title, lang), detail: violationDetails[i]?.[lang] ?? '', code: '',
    })),
  ];
}

/** Текст отчёта для печатной формы: те же пункты и нарушения, что в списке выбора. */
export function reportText(c: AuditCase, d: CabinetDocument) {
  const points = appealPoints(c, d, 'ru'), found = points.filter(p => p.kind === 'violation');
  return points.filter(p => p.kind === 'report-point').map(p => [
    p.number + '. ' + p.title,
    ...(p.number === found[0]?.section ? found.map(v => 'Нарушение № ' + v.number + '. ' + v.title + '. ' + v.detail) : []),
  ].join('\n')).join('\n');
}

const latest = (c: AuditCase, d: AuditDoc) => !c.documents.some(x => !x.hidden && x.sourceId === d.sourceId && x.version > d.version);
const issued = (d: CabinetDocument) => d.issuedOn ?? localDate(d.sentAt);

export function appealInfo(c: AuditCase, d: AuditDoc, day: string, lang: ComplaintLang): DocumentComplaint | null {
  if (!eligible(c, d)) return null;
  const deadline = appealDeadline(c, d);
  const report = d.kind === 'prescription' ? c.documents.filter(x => x.kind === 'report' && !x.hidden).at(-1) : undefined;
  return {
    knownOn: d.kind === 'report' ? localDate(d.receivedAt ?? d.sentAt) : d.receipt ? localDate(d.receipt.at) : null,
    deadline, available: !!deadline && deadline >= day && latest(c, d),
    relatedAct: report ? { number: report.number, issuedOn: issued(report) } : null,
    points: appealPoints(c, d, lang),
  };
}
export const withAppeals = (cabinet: Cabinet, cases: AuditCase[], day: string, lang: ComplaintLang): Cabinet => ({
  ...cabinet,
  cases: cabinet.cases.map(c => {
    const own = cases.find(x => x.id === c.id)!;
    return { ...c, documents: c.documents.map(d => ({
      ...d, issuedOn: eligible(c, d) ? issued(d) : d.issuedOn, complaint: appealInfo(own, d as AuditDoc, day, lang),
    })) };
  }),
});

const store = (s: State) => s.appeals ??= { drafts: [], submitted: [] };
export const appealsOf = (s: State) => s.appeals ?? { drafts: [], submitted: [] };

function targetOf(c: AuditCase, d: AuditDoc, day: string): ComplaintTarget {
  const info = appealInfo(c, d, day, 'ru');
  if (!info?.deadline) return fail('unavailable', 'Подача обращения по этому документу недоступна.');
  return {
    kind: d.kind === 'report' ? 'report' : 'prescription', title: d.title, number: d.number, issuedOn: issued(d), deadline: info.deadline,
    documentId: d.id, version: d.version, caseId: c.id, caseNumber: c.number, issuer: c.issuer, relatedAct: info.relatedAct,
  };
}
export const MAX_FILE = 8 * 1024 ** 2, MAX_TOTAL = 25 * 1024 ** 2;
function checkFiles(files: { size: number }[]) {
  if (files.length > 10 || files.some(f => !f.size || f.size > MAX_FILE) || files.reduce((n, f) => n + f.size, 0) > MAX_TOTAL)
    fail('appeal_files', 'Приложите до 10 непустых файлов, до 8 МБ каждый и до 25 МБ суммарно.');
}
const clip = (text: string, max: number) => text.trim().slice(0, max);

/** Общая часть сохранения и подачи: своя версия документа, свой черновик, вложения только из него. */
function prepare(s: State, documentId: string, input: ComplaintPayload, picked: Map<string, File[]>, day: string) {
  const { c, d } = lookup(s, documentId);
  if (!eligible(c, d)) fail('unavailable', 'Подача обращения по этому документу недоступна.');
  const { drafts, submitted } = store(s);
  if (submitted.some(x => x.id === input.id)) fail('already_submitted', 'Этот черновик уже подписан и подан.');
  const draft = drafts.find(x => x.documentId === documentId);
  if (draft ? draft.id !== input.id || draft.revision !== input.revision : input.revision > 0)
    fail('draft_conflict', 'Черновик изменился в другой вкладке. Откройте его заново.');
  const target = draft?.target ?? targetOf(c, d, day);
  const refs = new Map((draft?.grounds ?? []).flatMap(g => g.files).map(f => [f.id, f]));
  const kept = new Set(input.grounds.flatMap(g => g.keep));
  if ([...kept].some(id => !refs.has(id))) fail('draft_conflict', 'Вложение не относится к этому черновику.');
  checkFiles([...[...kept].map(id => refs.get(id)!), ...[...picked.values()].flat()]);
  const save = () => {
    s.files ??= {};
    for (const id of refs.keys()) if (!kept.has(id)) delete s.files[id];
    return input.grounds.map(g => ({
      id: g.id, pointId: g.pointId, circumstances: clip(g.circumstances, 8000),
      files: [...g.keep.map(id => refs.get(id)!), ...(picked.get(g.id) ?? []).map((file): FileRef => {
        const id = uid();
        s.files![id] = file;
        return { id, filename: file.name, size: file.size };
      })],
    }));
  };
  return { c, d, draft, target, save };
}

export function saveAppealDraft(s: State, documentId: string, input: ComplaintPayload, picked: Map<string, File[]>, at: string, day: string): ComplaintDraft {
  const { c, d, draft, target, save } = prepare(s, documentId, input, picked, day);
  if (!draft && (target.deadline < day || !latest(c, d))) fail('complaint_deadline', 'Срок подачи истёк.');
  const next: ComplaintDraft = {
    id: input.id, revision: input.revision + 1, documentId, lang: input.lang, target, updatedAt: at,
    postalAddress: clip(input.postalAddress, 400), place: clip(input.place, 200), leader: clip(input.leader, 200),
    leaderPosition: clip(input.leaderPosition, 200), other: clip(input.other, 8000), grounds: save(),
  };
  const own = store(s);
  own.drafts = [...own.drafts.filter(x => x.id !== next.id), next];
  if (!draft) addLog(s, c, isObjection(target) ? 'Сохранён черновик возражения' : 'Сохранён черновик жалобы', d);
  return next;
}

export function submitAppeal(s: State, documentId: string, input: ComplaintPayload, picked: Map<string, File[]>, at: string, day: string): SubmittedComplaint {
  // Повторная отправка того же пакета возвращает уже созданную карточку
  const repeat = appealsOf(s).submitted.find(x => x.id === input.id);
  if (repeat) return repeat;
  const { c, d, target, save } = prepare(s, documentId, input, picked, day);
  const objection = isObjection(target), noun = objection ? 'возражения' : 'жалобы';
  if (target.deadline < day || !latest(c, d)) fail('complaint_deadline', `Срок подачи ${noun} по этому документу истёк.`);
  if (objection ? !input.place.trim() : !input.postalAddress.trim())
    fail(objection ? 'complaint_place' : 'complaint_address', objection ? 'Укажите место составления.' : 'Укажите почтовый адрес.');
  if (!input.leader.trim()) fail('complaint_leader', 'Укажите ФИО руководителя.');
  if (!input.leaderPosition.trim()) fail('complaint_leader_position', 'Укажите должность руководителя.');
  const points = appealPoints(c, d, input.lang), chosen = input.grounds.map(g => g.pointId);
  if (!chosen.length || new Set(chosen).size !== chosen.length || chosen.some(id => !points.some(p => p.id === id)))
    fail('appeal_point', objection ? 'Выберите пункт отчёта или нарушение.' : 'Выберите оспариваемый пункт.');
  for (const g of input.grounds) {
    if (!g.circumstances.trim()) fail('appeal_text', objection ? 'Укажите доводы по каждому пункту.' : 'Укажите суть обращения по каждому пункту.');
    if (!g.keep.length && !picked.get(g.id)?.length) fail('appeal_evidence', 'Приложите документы по каждому пункту.');
  }
  const own = store(s);
  const prefix = (objection ? 'ВЗ-' : 'Ж-') + day.slice(0, 4) + '-';
  const count = own.submitted.filter(x => x.number.startsWith(prefix)).length;
  const { profile } = s;
  const appeal: SubmittedComplaint = {
    id: input.id, number: prefix + String(count + 1).padStart(3, '0'), lang: input.lang, target,
    applicant: { id: profile.id, idType: profile.idType, name: profile.name },
    // В возражении местонахождение берётся из профиля, в жалобе заявитель указывает почтовый адрес
    postalAddress: objection ? profile.region ?? '' : clip(input.postalAddress, 400), place: objection ? clip(input.place, 200) : '',
    leader: clip(input.leader, 200), leaderPosition: clip(input.leaderPosition, 200), other: objection ? '' : clip(input.other, 8000),
    grounds: save().map(g => ({ point: points.find(p => p.id === g.pointId)!, circumstances: g.circumstances, attachments: g.files })),
    submittedAt: at, registeredOn: null, dueOn: null, status: 'filed', reviewCaseId: null,
    signature: { actor: clip(input.leader, 200), at },
  };
  own.drafts = own.drafts.filter(x => x.id !== input.id);
  own.submitted.push(appeal);
  if (objection) {
    if (!d.receipt) {
      if (c.status === 'closed') d.receipt = { at, actor: profile.actor };
      else acknowledge(s, d.id);
    }
    if (current(d)?.choice === 'object') linkObjection(d, appeal);
  }
  addLog(s, c, `${objection ? 'Возражение' : 'Жалоба'} № ${appeal.number} · подано в АК`, d);
  return appeal;
}

/** Окно подписания: возражение и подпись отчёта «с возражениями» сохраняются одним действием. */
export function signWithObjection(s: State, documentId: string, input: ComplaintPayload, picked: Map<string, File[]>, at: string, day: string): SubmittedComplaint {
  const appeal = submitAppeal(s, documentId, input, picked, at, day);
  const { d } = lookup(s, documentId);
  if (current(d)?.choice !== 'object')
    dispatch(s, documentId, 'reply', 'sign', { ...blank(), choice: 'object', text: `Возражение № ${appeal.number}` }, current(d)?.id);
  return appeal;
}

/** Подпись отчёта «с возражениями» и поданное возражение — одна цепочка в карточке отчёта. */
function linkObjection(d: AuditDoc, appeal: SubmittedComplaint) {
  const history = d.history.appeal ??= [];
  if (history.at(-1)?.stage === 'draft') history.pop();
  history.push({ ...blank(), id: uid(), complaintId: appeal.id, version: history.length + 1, stage: 'sent',
    at: appeal.submittedAt, signedAt: appeal.submittedAt, sentAt: appeal.submittedAt });
  if (d.action) d.action.pending = false;
}

/** Есть ли что получить от учебного источника: регистрацию или окончательный ответ после срока замечаний. */
export function canAdvance(appeal: SubmittedComplaint, review: Inspection | undefined, day: string) {
  if (appeal.status === 'filed') return true;
  const last = review?.documents.find(d => d.kind === 'draft-decision');
  return appeal.status === 'reviewing' && !!last && !last.replies.length && !!last.action?.deadline && last.action.deadline < day;
}
export function advanceAppeal(s: State, id: string, at: string, day: string) {
  const appeal = appealsOf(s).submitted.find(x => x.id === id);
  if (!appeal) return fail('missing', 'Обращение не найдено.');
  const review = s.cases.find(c => c.id === appeal.reviewCaseId);
  if (!canAdvance(appeal, review, day)) return fail('unchanged', 'Новых сведений по обращению нет.');
  if (appeal.status === 'filed') {
    appeal.registeredOn = day;
    appeal.dueOn = dueOn(nextDay(day), REVIEW_DAYS);
    appeal.status = 'reviewing';
    appeal.reviewCaseId = openReview(s, appeal, at, day).id;
  } else closeReview(s, review as AuditCase, at, day);
}
