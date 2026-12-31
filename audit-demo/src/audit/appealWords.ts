import { dateText } from '../format';
import type { Dict, Lang } from '../i18n';
import type { ComplaintLang } from '../types';

/** Базовый словарь написан для жалоб профконтроля. Здесь — тексты для ВГА и СВА. */
type Words = Partial<Omit<Dict['complaint'], 'issues' | 'headings'>> & { issues?: Record<string, string>; headings?: Record<string, string> };
type Extra = { acknowledge: string; place: string; receiptNote: string; signBoth: string; submitted: string; expired: (date: string) => string };

const common: Record<Lang, Words> = {
  ru: {
    registry: 'Жалобы и возражения', filed: 'Подано', backToComplaints: 'К жалобам и возражениям', issuer: 'Орган аудита',
    empty: 'Поданных жалоб и возражений пока нет',
    emptyHint: 'Откройте проверку и нажмите «Направить возражение» у аудиторского отчёта или «Направить жалобу» у предписания.',
    noMatches: 'Жалобы и возражения по этому запросу не найдены',
    printIssuer: 'Наименование органа, проводившего аудит', linkedAct: 'Связанный аудиторский отчёт', signed: 'Учебная подпись',
    headings: { report: 'Возражение на аудиторский отчёт' },
    complaintNumber: number => `${number.startsWith('ВЗ-') ? 'Возражение' : 'Жалоба'} № ${number}`,
  },
  kk: {
    registry: 'Шағымдар мен қарсылықтар', filed: 'Берілді', backToComplaints: 'Шағымдар мен қарсылықтарға', issuer: 'Аудит органы',
    empty: 'Әзірге берілген шағымдар мен қарсылықтар жоқ',
    emptyHint: 'Тексеруді ашып, аудиторлық есептің жанындағы «Қарсылық жолдау» немесе нұсқаманың жанындағы «Шағым жолдау» батырмасын басыңыз.',
    noMatches: 'Сұрау бойынша шағымдар мен қарсылықтар табылмады',
    printIssuer: 'Аудит жүргізген органның атауы', linkedAct: 'Байланысты аудиторлық есеп', signed: 'Оқу қолтаңбасы',
    headings: { report: 'Аудиторлық есепке қарсылық' },
    complaintNumber: number => `№ ${number} ${number.startsWith('ВЗ-') ? 'қарсылық' : 'шағым'}`,
  },
};
const complaint: Record<Lang, Words & Extra> = {
  ru: {
    unavailableHint: 'Откройте предписание в карточке проверки.', submitted: 'Направленная жалоба',
    submitNote: 'Учебное подписание без ЭЦП. Жалоба сохраняется только в этом браузере.',
    signatureText: 'Жалоба будет подписана от имени руководителя и передана в учебную Апелляционную комиссию. ЭЦП не используется. После подачи изменить жалобу нельзя.',
    issues: { evidence: 'Приложите документы по этому пункту.' },
    acknowledge: '', place: '', receiptNote: '', signBoth: '', expired: date => `Срок подачи жалобы истёк ${date}`,
  },
  kk: {
    unavailableHint: 'Тексеру карточкасынан нұсқаманы ашыңыз.', submitted: 'Жолданған шағым',
    submitNote: 'ЭЦҚ-сыз оқу режимі. Шағым тек осы браузерде сақталады.',
    signatureText: 'Шағымға басшының атынан қол қойылып, ол оқу Апелляциялық комиссиясына беріледі. ЭЦҚ қолданылмайды. Берілгеннен кейін шағымды өзгерту мүмкін емес.',
    issues: { evidence: 'Осы тармақ бойынша құжаттарды тіркеңіз.' },
    acknowledge: '', place: '', receiptNote: '', signBoth: '', expired: date => `Шағым беру мерзімі ${date} аяқталды`,
  },
};
const objection: Record<Lang, Words & Extra> = {
  ru: {
    action: 'Направить возражение', acknowledge: 'Ознакомиться с возражением', formTitle: 'Подача возражения', complaint: 'Возражение',
    documentFiled: 'Возражение направлено', submitted: 'Направленное возражение', document: 'Аудиторский отчёт',
    language: 'Язык возражения', sections: 'Разделы возражения', place: 'Место составления', address: 'Местонахождение',
    grounds: 'Обстоятельства и доказательства', actPoints: 'Пункты отчёта', circumstances: 'Доводы',
    circumstancesHint: 'Укажите обстоятельства, на которых основаны ваши требования', attachments: 'Доказательства',
    submitNote: 'Учебное подписание без ЭЦП. Возражение сохраняется только в этом браузере.',
    receiptNote: 'При подаче регистрируется и ознакомление с отчётом.',
    signBoth: 'Отчёт будет подписан с возражениями, а возражение сразу подано в Апелляционную комиссию. Изменить их после подписания нельзя. Учебное подписание без ЭЦП.', draftTitle: 'Черновик возражения',
    signAndSubmit: 'Подписать и подать возражение', signatureTitle: 'Подписание возражения', signing: 'Подписываем возражение…',
    signatureText: 'Возражение будет подписано от имени руководителя и передано в учебную Апелляционную комиссию. ЭЦП не используется. После подачи изменить возражение нельзя.',
    unavailable: 'Подача возражения недоступна', unavailableHint: 'Откройте аудиторский отчёт в карточке проверки.',
    storageError: 'Не удалось сохранить возражение. Повторите попытку.',
    alreadySubmitted: 'Этот черновик уже подписан и подан. Возражение доступно в разделе «Апелляционная комиссия».',
    issues: {
      place: 'Укажите место составления.', point: 'Выберите пункт отчёта или нарушение.', circumstances: 'Укажите доводы по этому пункту.',
      evidence: 'Приложите документы по этому пункту.', deadline: 'Срок подачи возражения по этому отчёту истёк.',
    },
    pointLabel: (p: { kind: string; number: string; section?: string }) =>
      p.kind === 'violation' ? `Нарушение № ${p.number} · п. ${p.section} отчёта` : `Пункт ${p.number} отчёта`,
    expired: date => `Срок подачи возражения истёк ${date}`,
  },
  kk: {
    action: 'Қарсылық жолдау', acknowledge: 'Қарсылық білдіріп танысу', formTitle: 'Қарсылық беру', complaint: 'Қарсылық',
    documentFiled: 'Қарсылық жолданды', submitted: 'Жолданған қарсылық', document: 'Аудиторлық есеп', deadline: 'Қарсылық беру мерзімі',
    language: 'Қарсылық тілі', sections: 'Қарсылық бөлімдері', place: 'Жасалған жері', address: 'Орналасқан жері',
    grounds: 'Мән-жайлар мен дәлелдемелер', actPoints: 'Есептің тармақтары', circumstances: 'Дәлелдер',
    circumstancesHint: 'Талаптарыңыз негізделетін мән-жайларды көрсетіңіз', attachments: 'Дәлелдемелер',
    submitNote: 'ЭЦҚ-сыз оқу режимі. Қарсылық тек осы браузерде сақталады.',
    receiptNote: 'Қарсылық берілгенде есеппен танысу да тіркеледі.',
    signBoth: 'Есепке қарсылықтармен қол қойылып, қарсылық бірден Апелляциялық комиссияға беріледі. Қол қойылғаннан кейін оларды өзгерту мүмкін емес. ЭЦҚ-сыз оқу режимі.', draftTitle: 'Қарсылық жобасы',
    signAndSubmit: 'Қол қою және қарсылық беру', signatureTitle: 'Қарсылыққа қол қою', signing: 'Қарсылыққа қол қойылуда…',
    signatureText: 'Қарсылыққа басшының атынан қол қойылып, ол оқу Апелляциялық комиссиясына беріледі. ЭЦҚ қолданылмайды. Берілгеннен кейін қарсылықты өзгерту мүмкін емес.',
    unavailable: 'Қарсылық беру қолжетімсіз', unavailableHint: 'Тексеру карточкасынан аудиторлық есепті ашыңыз.',
    storageError: 'Қарсылықты сақтау мүмкін болмады. Қайта көріңіз.',
    alreadySubmitted: 'Бұл жобаға қол қойылып, ол берілді. Қарсылық «Апелляциялық комиссия» бөлімінде қолжетімді.',
    issues: {
      place: 'Жасалған жерін көрсетіңіз.', point: 'Есептің тармағын немесе бұзушылықты таңдаңыз.',
      circumstances: 'Осы тармақ бойынша дәлелдерді көрсетіңіз.', evidence: 'Осы тармақ бойынша құжаттарды тіркеңіз.',
      deadline: 'Осы есеп бойынша қарсылық беру мерзімі аяқталды.',
    },
    pointLabel: (p: { kind: string; number: string; section?: string }) =>
      p.kind === 'violation' ? `№ ${p.number} бұзушылық · есептің ${p.section}-тармағы` : `Есептің ${p.number}-тармағы`,
    expired: date => `Қарсылық беру мерзімі ${date} аяқталды`,
  },
};

const merge = (base: Dict['complaint'], own: Words): Dict['complaint'] => ({
  ...base, ...own, headings: { ...base.headings, ...own.headings }, issues: { ...base.issues, ...own.issues },
});
/** Общие тексты реестра и карточки. */
export const registryWords = (base: Dict['complaint'], lang: Lang) => merge(base, common[lang]);
/** Тексты по виду документа: возражение на отчёт или жалоба на предписание. */
export const appealWords = (base: Dict['complaint'], lang: Lang, kind: string): Dict['complaint'] & Extra => {
  const own = kind === 'report' ? objection[lang] : complaint[lang];
  return { ...merge(registryWords(base, lang), own), acknowledge: own.acknowledge, place: own.place, receiptNote: own.receiptNote, signBoth: own.signBoth,
    submitted: own.submitted, expired: own.expired };
};
export const expiredText = (kind: string, deadline: string, lang: Lang) =>
  (kind === 'report' ? objection : complaint)[lang].expired(dateText(deadline, lang));

/** Постоянные тексты печатной формы возражения, рисунки 1 и 2 постановки. */
export const objectionPaper: Record<ComplaintLang, {
  to: string; copy: string; filed: (date: string) => string; title: string; subject: (number: string, date: string) => string;
  applicant: string; bin: string; issuer: string; grounds: string; point: (n: string) => string; violation: (n: string, section: string) => string;
  files: string; filesOf: (n: string) => string; filesOfViolation: (n: string) => string; leader: string;
}> = {
  ru: {
    to: 'Возражение Апелляционной комиссии при уполномоченном органе по внутреннему государственному аудиту и финансовому контролю',
    copy: 'Копия:', filed: date => date, title: 'Возражение', subject: (number, date) => `На аудиторский отчёт № ${number} от ${date}`,
    applicant: 'Фамилия, имя, отчество (при его наличии) либо полное наименование лица, подающего возражение, его место жительства (место нахождения):',
    bin: 'Бизнес-идентификационный номер:',
    issuer: 'Наименование уполномоченного органа по внутреннему государственному аудиту, проводившего государственный аудит:',
    grounds: 'Обстоятельства, на которые объект государственного аудита, подавший возражение, основывает свои требования, и доказательства, подтверждающие эти обстоятельства.',
    point: n => `Пункт № ${n}.`, violation: (n, section) => `Нарушение № ${n} (пункт ${section} отчёта).`,
    files: 'Перечень прилагаемых документов:', filesOf: n => `К пункту № ${n}:`, filesOfViolation: n => `К нарушению № ${n}:`,
    leader: 'Руководитель объекта государственного аудита:',
  },
  kk: {
    to: 'Ішкі мемлекеттік аудит және қаржылық бақылау жөніндегі уәкілетті органның жанындағы апелляциялық комиссия',
    copy: 'Көшірмесі:', filed: date => `${date} ж.`, title: 'Қарсылық', subject: (number, date) => `${date} жылғы № ${number} аудиторлық есепке`,
    applicant: 'Тегі, аты, әкесінің аты (ол болған жағдайда) немесе қарсылық иесінің толық атауы, оның тұрғылықты жері (орналасқан жері):',
    bin: 'Бизнес-сәйкестендіру нөмірі:',
    issuer: 'Мемлекеттік аудит жүргізген ішкі мемлекеттік аудит жөніндегі уәкілетті органның атауы:',
    grounds: 'Қарсылық беретін мемлекеттік аудит объектісі өз талаптарын негіздейтін мән-жайлар және осы мән-жайларды растайтын дәлелдемелер.',
    point: n => `№ ${n}.`, violation: (n, section) => `№ ${n} бұзушылық (есептің ${section}-тармағы).`,
    files: 'Қоса тіркелген құжаттар тізімі:', filesOf: n => `№ ${n} тармаққа:`, filesOfViolation: n => `№ ${n} бұзушылыққа:`,
    leader: 'Мемлекеттік аудит объектісінің басшысы:',
  },
};
