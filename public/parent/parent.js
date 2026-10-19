// Parent account (Karim, 18 Oct 2026): the same pages as the academy website's account area —
// Dashboard, Players, Invoices, Installment Invoices, Change Password, Logout — with improvements:
// what is owed and the next due on the dashboard, player details with training, reports and
// documents, one row per invoice with paid and balance, instalment states, wallet history,
// English / Arabic, a phone layout. View only. Staff can open it acting as the parent (account
// switch): a banner says so and the password can't be changed. Talks only to /api/v1/parent/*.
const API = '/api/v1/parent';
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
let TOKEN = null, MUST = false, ACTING = false, LANG = 'en', PAGE = 'dashboard', KID = null, DATA = null;
try {
  TOKEN = sessionStorage.getItem('ll-parent'); MUST = sessionStorage.getItem('ll-parent-mcp') === '1';
  ACTING = sessionStorage.getItem('ll-parent-act') === '1'; LANG = localStorage.getItem('ll-lang') === 'ar' ? 'ar' : 'en';
} catch {}

// ------------------------------------------------------------------ words
// Arabic wording to be checked by a native speaker before parents are told about the portal.
const W = {
  en: {
    welcome: 'Welcome Back', signinHint: 'Parents sign in here to see their children, invoices and reports.', email: 'Email', password: 'Password', login: 'Login',
    forgot: 'Reset Password / Forgot Password?', forgotT: 'Forgot Password', forgotHint: "Enter the email you sign in with. We'll email you a link to choose a new password.", sendLink: 'Send link',
    checkEmail: 'Check your email', linkInfo: 'The link works for 60 minutes. Nothing arrived? Check your junk folder, or call the academy.', backSignin: 'Back to login',
    newPw: 'Choose a new password', pwRule: 'At least 8 characters, with letters and a number.', newPassword: 'New Password', again: 'Confirm Password', savePw: 'Update Password',
    pwDiffer: 'The two passwords are different.', pwSaved: 'Password updated', pwSavedSign: 'Password saved — log in with it now',
    tempHint: 'You signed in with a temporary password. Choose your own to continue.', tempPw: 'Temporary Password', curPw: 'Current Password', lang: 'العربـيـة',
    accountArea: 'Account Area', dashboard: 'Dashboard', players: 'Players', invoices: 'Invoices', installments: 'Installment Invoices', wallet: 'Wallet', changePw: 'Change Password', logout: 'Logout', closeView: 'Switch to Admin',
    walletLine: 'Wallet: {amount}', toPayLine: 'To pay: {amount}',
    stillToPay: 'Amount due', nextDue: 'Next payment', allPaid: 'All paid', thanks: 'Thank you — nothing is owed.', dueBy: 'Due by {date}', overdueSince: 'Overdue since {date}',
    instOf: 'Instalment {seq} of {of}', news: 'Updates', noNews: 'No updates right now.',
    n_OVERDUE: '{what} of {invoice} was due on {date}', n_DUE_SOON: '{what} of {invoice} is due on {date}', n_REPORT: "{child}'s {term} report is ready", n_EMAIL: 'We emailed you: {text}', payment: 'Payment',
    accountDetails: 'Account Details', fullName: 'Full Name', emailAddr: 'Email Address', secEmail: 'Secondary Email Address', whose: 'Whose email', mobile: 'Mobile Number', nationality: 'Nationality', area: 'Area', address: 'Address', parentNo: 'Parent No',
    editProfile: 'Edit Profile', profile: 'Profile', update: 'Update', cancel: 'Cancel', saved: 'Profile updated', emailNote: 'To change the email you sign in with, contact the academy.',
    playersList: 'Players List', sno: 'S No.', name: 'Name', dob: 'DOB', category: 'Category', team: 'Team', term: 'Term', training: 'Training', actions: 'Actions', view: 'View',
    viewOnly: 'To add a player or change a term or training days, please contact the academy.', playerDetails: 'Player Details', playerName: 'Player Name', gender: 'Gender', male: 'Male', female: 'Female',
    kitSize: 'Kit Size', coach: 'Coach', location: 'Location', days: 'Days', ownDays: 'own days', package: 'Term / Package', season: 'Season', perWeekL: 'Sessions a week', nextTraining: 'Next Training', notPlaced: 'Not placed on a team yet', noTerm: 'No term booked',
    reports: 'Term Reports', noReports: 'No report yet.', download: 'Download', documents: 'Documents', type: 'Document', status: 'Status', upload: 'Upload', replace: 'Replace', uploaded: 'Uploaded {date}', missing: 'Missing', uploadedOk: 'Document uploaded',
    docHint: 'Photo or PDF, 1.5 MB at most. Photos are made smaller before they are sent.', back: 'Back',
    doc_PHOTO: 'Photo', doc_EMIRATES_ID_FRONT: 'Emirates ID Front', doc_EMIRATES_ID_BACK: 'Emirates ID Back', doc_MEDICAL_INSURANCE: 'Medical Insurance',
    invoiceList: 'Invoice List', invoiceNo: 'Invoice No', playerName2: 'Player Name', termDetails: 'Term Details', amount: 'Amount', paid: 'Paid', balance: 'Balance', action: 'Action', downloadInv: 'Download Invoice', noInvoices: 'No invoices yet.',
    instList: 'Installment Invoices', instNo: 'Instalment', dueDate: 'Due Date', noInst: 'No instalment plans.', instHint: 'Invoices paid in instalments, with each instalment and where it stands.',
    st_PAID: 'Paid', st_WAIVED: 'Waived', st_PART_PAID: 'Part paid', st_OVERDUE: 'Overdue', st_READY: 'Due', st_DUE: 'Due today', st_UPCOMING: 'Not paid yet', inv_PAID: 'Paid', inv_DUE: 'Payment pending', inv_PART_PAID: 'Partial payment', inv_OVERDUE: 'Overdue',
    walletT: 'Wallet', balanceNow: 'Balance', date: 'Date', what: 'Details', credit: 'Credit', used: 'Used', noWallet: 'No wallet activity.',
    payInfo: 'To pay, use the bank details on the invoice, or call the academy.', pay: 'Pay', payAmount: 'Pay {amount}', paySoon: 'Online payment is coming soon. For now, use the bank details on the invoice, or call the academy.', payComing: 'Coming soon',
    acting: 'Staff view: {staff} is acting as {parent} ({ref}). Everything here is recorded.', actPwNo: 'The password cannot be changed in staff view.', wrong: 'Something went wrong.', again2: 'Please log in again.',
  },
  ar: {
    welcome: 'مرحباً بعودتك', signinHint: 'سجّل الدخول لمتابعة أبنائك وفواتيرك وتقاريرهم.', email: 'البريد الإلكتروني', password: 'كلمة المرور', login: 'تسجيل الدخول',
    forgot: 'إعادة تعيين كلمة المرور / نسيت كلمة المرور؟', forgotT: 'نسيت كلمة المرور', forgotHint: 'أدخل البريد الإلكتروني الذي تسجل الدخول به، وسنرسل لك رابطاً لاختيار كلمة مرور جديدة.', sendLink: 'إرسال الرابط',
    checkEmail: 'تحقق من بريدك الإلكتروني', linkInfo: 'الرابط صالح لمدة 60 دقيقة. لم يصلك شيء؟ تحقق من مجلد البريد غير المرغوب فيه أو اتصل بالأكاديمية.', backSignin: 'العودة لتسجيل الدخول',
    newPw: 'اختر كلمة مرور جديدة', pwRule: '8 أحرف على الأقل، تتضمن حروفاً ورقماً واحداً على الأقل.', newPassword: 'كلمة المرور الجديدة', again: 'تأكيد كلمة المرور', savePw: 'تحديث كلمة المرور',
    pwDiffer: 'كلمتا المرور غير متطابقتين.', pwSaved: 'تم تحديث كلمة المرور', pwSavedSign: 'تم حفظ كلمة المرور — سجّل الدخول بها الآن',
    tempHint: 'لقد سجلت الدخول بكلمة مرور مؤقتة. اختر كلمة مرورك للمتابعة.', tempPw: 'كلمة المرور المؤقتة', curPw: 'كلمة المرور الحالية', lang: 'English',
    accountArea: 'منطقة الحساب', dashboard: 'لوحة التحكم', players: 'اللاعبون', invoices: 'الفواتير', installments: 'فواتير الأقساط', wallet: 'المحفظة', changePw: 'تغيير كلمة المرور', logout: 'تسجيل الخروج', closeView: 'العودة للإدارة',
    walletLine: 'المحفظة: {amount}', toPayLine: 'المستحق: {amount}',
    stillToPay: 'المبلغ المستحق', nextDue: 'الدفعة القادمة', allPaid: 'تم السداد', thanks: 'شكراً لك — لا توجد مبالغ مستحقة.', dueBy: 'مستحق بتاريخ {date}', overdueSince: 'متأخر منذ {date}',
    instOf: 'القسط {seq} من {of}', news: 'آخر المستجدات', noNews: 'لا توجد مستجدات حالياً.',
    n_OVERDUE: '{what} من {invoice} كان مستحقاً بتاريخ {date}', n_DUE_SOON: '{what} من {invoice} مستحق بتاريخ {date}', n_REPORT: 'تقرير {term} الخاص بـ {child} جاهز', n_EMAIL: 'أرسلنا إليك: {text}', payment: 'الدفعة',
    accountDetails: 'تفاصيل الحساب', fullName: 'الاسم الكامل', emailAddr: 'البريد الإلكتروني', secEmail: 'البريد الإلكتروني الثانوي', whose: 'لمن هذا البريد', mobile: 'رقم الهاتف المتحرك', nationality: 'الجنسية', area: 'المنطقة', address: 'العنوان', parentNo: 'رقم ولي الأمر',
    editProfile: 'تعديل الملف الشخصي', profile: 'الملف الشخصي', update: 'تحديث', cancel: 'إلغاء', saved: 'تم تحديث الملف الشخصي', emailNote: 'لتغيير البريد الذي تسجل الدخول به، يرجى التواصل مع الأكاديمية.',
    playersList: 'قائمة اللاعبين', sno: 'الرقم', name: 'الاسم', dob: 'تاريخ الميلاد', category: 'الفئة', team: 'الفريق', term: 'الفصل', training: 'التدريب', actions: 'الإجراءات', view: 'عرض',
    viewOnly: 'لإضافة لاعب أو تغيير الفصل أو أيام التدريب، يرجى التواصل مع الأكاديمية.', playerDetails: 'تفاصيل اللاعب', playerName: 'اسم اللاعب', gender: 'الجنس', male: 'ذكر', female: 'أنثى',
    kitSize: 'مقاس الطقم', coach: 'المدرب', location: 'الموقع', days: 'الأيام', ownDays: 'أيام خاصة', package: 'الفصل / الباقة', season: 'الموسم', perWeekL: 'الحصص أسبوعياً', nextTraining: 'التمرين القادم', notPlaced: 'لم يُحدد الفريق بعد', noTerm: 'لا يوجد فصل محجوز',
    reports: 'تقارير الفصل', noReports: 'لا يوجد تقرير بعد.', download: 'تحميل', documents: 'المستندات', type: 'المستند', status: 'الحالة', upload: 'رفع', replace: 'استبدال', uploaded: 'تم الرفع {date}', missing: 'غير مرفوع', uploadedOk: 'تم رفع المستند',
    docHint: 'صورة أو ملف PDF، بحد أقصى 1.5 ميغابايت. يتم تصغير الصور قبل إرسالها.', back: 'رجوع',
    doc_PHOTO: 'الصورة الشخصية', doc_EMIRATES_ID_FRONT: 'الهوية الإماراتية (الأمام)', doc_EMIRATES_ID_BACK: 'الهوية الإماراتية (الخلف)', doc_MEDICAL_INSURANCE: 'التأمين الصحي',
    invoiceList: 'قائمة الفواتير', invoiceNo: 'رقم الفاتورة', playerName2: 'اسم اللاعب', termDetails: 'تفاصيل الفصل', amount: 'المبلغ', paid: 'المدفوع', balance: 'المتبقي', action: 'الإجراء', downloadInv: 'تحميل الفاتورة', noInvoices: 'لا توجد فواتير بعد.',
    instList: 'فواتير الأقساط', instNo: 'القسط', dueDate: 'تاريخ الاستحقاق', noInst: 'لا توجد خطط أقساط.', instHint: 'الفواتير المقسطة، مع كل قسط وحالته.',
    st_PAID: 'مدفوع', st_WAIVED: 'معفى', st_PART_PAID: 'مدفوع جزئياً', st_OVERDUE: 'متأخر', st_READY: 'مستحق', st_DUE: 'مستحق اليوم', st_UPCOMING: 'لم يُدفع بعد', inv_PAID: 'مدفوعة', inv_DUE: 'بانتظار الدفع', inv_PART_PAID: 'مدفوعة جزئياً', inv_OVERDUE: 'متأخرة',
    walletT: 'المحفظة', balanceNow: 'الرصيد', date: 'التاريخ', what: 'التفاصيل', credit: 'إضافة', used: 'استخدام', noWallet: 'لا توجد حركات في المحفظة.',
    payInfo: 'للدفع، استخدم بيانات الحساب البنكي الواردة في الفاتورة أو اتصل بالأكاديمية.', pay: 'ادفع', payAmount: 'ادفع {amount}', paySoon: 'الدفع الإلكتروني قريباً. حالياً، استخدم بيانات الحساب البنكي الواردة في الفاتورة أو اتصل بالأكاديمية.', payComing: 'قريباً',
    acting: 'عرض الموظفين: {staff} يتصفح حساب {parent} ({ref}). يتم تسجيل كل ما يحدث هنا.', actPwNo: 'لا يمكن تغيير كلمة المرور من عرض الموظفين.', wrong: 'حدث خطأ ما.', again2: 'يرجى تسجيل الدخول مرة أخرى.',
  },
};
/** Words the server sends in English (packages, invoice purposes, wallet) — Arabic where we have it. */
const AR_TERMS = {
  'Full season': 'الموسم الكامل', 'Term 1': 'الفصل الأول', 'Term 2': 'الفصل الثاني', 'Term 3': 'الفصل الثالث', 'Terms 1 & 2': 'الفصلان الأول والثاني',
  'Terms 2 & 3': 'الفصلان الثاني والثالث', 'Camp': 'المخيم', 'Kit': 'الطقم الرياضي', 'League': 'الدوري', 'Squad move-up': 'الانتقال إلى مستوى أعلى',
  'Balance from earlier seasons': 'رصيد من مواسم سابقة', 'Refund into your wallet': 'استرداد إلى محفظتك', 'Overpayment kept as credit': 'مبلغ زائد محفوظ كرصيد',
  'Sibling discount credit': 'رصيد خصم الإخوة', 'Credit from the academy': 'رصيد من الأكاديمية', 'Adjustment': 'تسوية', 'Used to pay an invoice': 'استُخدم لدفع فاتورة',
  'Credit cancelled': 'إلغاء رصيد', 'Wallet payment returned': 'إرجاع دفعة المحفظة',
};
const AR_DAYS = { Mon: 'الإثنين', Tue: 'الثلاثاء', Wed: 'الأربعاء', Thu: 'الخميس', Fri: 'الجمعة', Sat: 'السبت', Sun: 'الأحد' };
const t = (k, v = {}) => String((W[LANG] && W[LANG][k]) ?? W.en[k] ?? k).replace(/\{(\w+)\}/g, (m, x) => (x in v ? v[x] : m));
const tr = (s) => (LANG === 'ar' && s ? String(s).split(' + ').map((x) => AR_TERMS[x] ?? x).join(' + ') : s);
/** "Tue & Thu · 5:00–6:30 pm" in Arabic: day names and pm/am. */
const trDays = (s) => (LANG === 'ar' && s ? String(s).replace(/\b(Mon|Tue|Wed|Thu|Fri|Sat|Sun)\b/g, (d) => AR_DAYS[d]).replace(/ & /g, ' و ').replace(/\bpm\b/g, 'م').replace(/\bam\b/g, 'ص') : s);
const perWeek = (n) => (LANG === 'ar' ? (n === 1 ? 'مرة واحدة' : n === 2 ? 'مرتان' : n + ' مرات') : n + '×');
const loc = () => (LANG === 'ar' ? 'ar-AE-u-nu-latn' : 'en-GB');
const money = (n) => { const v = Number(n || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); return LANG === 'ar' ? `${v} درهم` : `${v} AED`; };
const dmy = (d) => (d ? new Date(String(d).length === 10 ? d + 'T00:00:00' : d).toLocaleDateString(loc(), { day: '2-digit', month: '2-digit', year: 'numeric' }) : '—');
const when = (d) => new Date(d).toLocaleString(loc(), { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', hour12: true, timeZone: 'Asia/Dubai' });

function toast(m) { const x = $('toast'); x.textContent = m; x.classList.add('on'); setTimeout(() => x.classList.remove('on'), 2600); }
function save(tok, must, acting) {
  TOKEN = tok; MUST = !!must; ACTING = !!acting;
  try {
    if (tok) { sessionStorage.setItem('ll-parent', tok); sessionStorage.setItem('ll-parent-mcp', must ? '1' : '0'); sessionStorage.setItem('ll-parent-act', acting ? '1' : '0'); }
    else { ['ll-parent', 'll-parent-mcp', 'll-parent-act', 'll-parent-page', 'll-parent-kid'].forEach((k) => sessionStorage.removeItem(k)); }
  } catch {}
}
async function api(path, opts = {}) {
  const res = await fetch(API + path, { ...opts, headers: { 'Content-Type': 'application/json', ...(TOKEN ? { Authorization: 'Bearer ' + TOKEN } : {}) } });
  const txt = await res.text(); let body; try { body = txt ? JSON.parse(txt) : null; } catch { body = txt; }
  if (!res.ok) { const e = new Error((Array.isArray(body?.message) ? body.message.join(' ') : body?.message) || res.statusText); e.status = res.status; e.body = body; throw e; }
  return body;
}
/** Open a file the API serves (invoice PDF, report, document) — the sign-in goes in the header, never in a link. */
async function openFile(path) {
  const res = await fetch(API + path, { headers: { Authorization: 'Bearer ' + TOKEN } });
  if (!res.ok) { toast(t('wrong')); return; }
  const url = URL.createObjectURL(await res.blob());
  const a = document.createElement('a'); a.href = url; a.target = '_blank'; a.rel = 'noopener'; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
function applyLang() {
  document.documentElement.lang = LANG; document.documentElement.dir = LANG === 'ar' ? 'rtl' : 'ltr';
  $('p-lang').textContent = t('lang');
}

// ------------------------------------------------------------------ login, forgot, reset (the website's "Welcome Back" card)
const cg = (id, label, attrs = '', value = '') => `<div class="control-group"><label class="form-label" for="${id}">${label}</label><input id="${id}" ${attrs} value="${esc(value)}"></div>`;
function signinShell(inner) { $('p-act').hidden = true; $('p-view').innerHTML = `<div class="signin">${inner}</div>`; }

function loginView(msg) {
  signinShell(`<h1>${t('welcome')}</h1><p>${t('signinHint')}</p>
    ${cg('l-email', t('email'), 'type="email" autocomplete="username"')}${cg('l-pass', t('password'), 'type="password" autocomplete="current-password"')}
    <button class="btn" id="l-go">${t('login')}</button><div class="err" id="l-err">${esc(msg || '')}</div>
    <div class="links"><a id="l-forgot">${t('forgot')}</a></div>`);
  const go = async () => {
    $('l-err').textContent = ''; $('l-go').disabled = true;
    try { const r = await api('/auth/login', { method: 'POST', body: JSON.stringify({ email: $('l-email').value.trim(), password: $('l-pass').value }) }); save(r.accessToken, r.mustChangePassword, false); PAGE = 'dashboard'; route(); }
    catch (e) { $('l-err').textContent = e.message; } finally { if ($('l-go')) $('l-go').disabled = false; }
  };
  $('l-go').onclick = go; $('l-pass').onkeydown = (e) => { if (e.key === 'Enter') go(); };
  $('l-forgot').onclick = () => forgotView($('l-email').value.trim());
  $('l-email').focus();
}
function forgotView(email) {
  signinShell(`<h1>${t('forgotT')}</h1><p>${t('forgotHint')}</p>${cg('f-email', t('email'), 'type="email" autocomplete="username"', email)}
    <button class="btn" id="f-go">${t('sendLink')}</button><div class="err" id="f-err"></div><div class="links"><a id="f-back">${t('backSignin')}</a></div>`);
  const back = () => { $('f-back').onclick = () => loginView(); };
  const go = async () => {
    const em = $('f-email').value.trim();
    if (!/^\S+@\S+\.\S+$/.test(em)) { $('f-err').textContent = t('email'); return; }
    $('f-err').textContent = ''; $('f-go').disabled = true;
    try {
      const r = await api('/auth/forgot', { method: 'POST', body: JSON.stringify({ email: em }) });
      signinShell(`<h1>${t('checkEmail')}</h1><p>${esc(LANG === 'ar' ? 'إذا كان لهذا البريد حساب ولي أمر، فقد أرسلنا إليه رابطاً لاختيار كلمة مرور جديدة.' : r.message)}</p><p>${t('linkInfo')}</p><div class="links"><a id="f-back">${t('backSignin')}</a></div>`);
      back();
    } catch (e) { $('f-err').textContent = e.message; if ($('f-go')) $('f-go').disabled = false; }
  };
  $('f-go').onclick = go; $('f-email').onkeydown = (e) => { if (e.key === 'Enter') go(); };
  back(); $('f-email').focus();
}
function resetView(token) {
  signinShell(`<h1>${t('newPw')}</h1><p>${t('pwRule')}</p>${cg('r-new', t('newPassword'), 'type="password" autocomplete="new-password"')}${cg('r-new2', t('again'), 'type="password" autocomplete="new-password"')}
    <button class="btn" id="r-go">${t('savePw')}</button><div class="err" id="r-err"></div>`);
  $('r-go').onclick = async () => {
    const n1 = $('r-new').value, n2 = $('r-new2').value;
    if (n1 !== n2) { $('r-err').textContent = t('pwDiffer'); return; }
    $('r-go').disabled = true;
    try { const r = await api('/auth/reset', { method: 'POST', body: JSON.stringify({ token, newPassword: n1 }) }); loginView(); $('l-email').value = r.email || ''; $('l-pass').focus(); toast(t('pwSavedSign')); }
    catch (e) { $('r-err').textContent = e.message; $('r-go').disabled = false; }
  };
  $('r-new').focus();
}
/** First sign-in with a temporary password: choose your own before anything else. */
function firstPasswordView() {
  signinShell(`<h1>${t('changePw')}</h1><p>${t('tempHint')} ${t('pwRule')}</p>${cg('c-cur', t('tempPw'), 'type="password" autocomplete="current-password"')}
    ${cg('c-new', t('newPassword'), 'type="password" autocomplete="new-password"')}${cg('c-new2', t('again'), 'type="password" autocomplete="new-password"')}
    <button class="btn" id="c-go">${t('savePw')}</button><div class="err" id="c-err"></div>`);
  $('c-go').onclick = () => changePassword();
}
async function changePassword() {
  const n1 = $('c-new').value, n2 = $('c-new2').value;
  if (n1 !== n2) { $('c-err').textContent = t('pwDiffer'); return; }
  try { const r = await api('/auth/change-password', { method: 'POST', body: JSON.stringify({ currentPassword: $('c-cur').value, newPassword: n1 }) }); save(r.accessToken, false, false); toast(t('pwSaved')); PAGE = 'dashboard'; route(); }
  catch (e) { $('c-err').textContent = e.message; }
}

// ------------------------------------------------------------------ the account area
const MENU = ['dashboard', 'players', 'invoices', 'installments', 'wallet', 'changePw'];
const TITLE = { dashboard: 'accountArea', profile: 'profile', players: 'players', player: 'playerDetails', invoices: 'invoiceList', installments: 'instList', wallet: 'walletT', changePw: 'changePw' };
const st = (cls, text) => `<span class="st ${cls}">${esc(text)}</span>`;
const invSt = (s) => st(s === 'PAID' ? 'good' : s === 'OVERDUE' ? 'bad' : 'warn', t('inv_' + s));
const instSt = (s) => st(s === 'PAID' || s === 'WAIVED' ? 'good' : s === 'OVERDUE' ? 'bad' : 'warn', t('st_' + s));
/** Pay an invoice (or one instalment). Frozen until the payment gateway is connected. */
const payBtn = (invoiceId, amount, seq) => (DATA.onlinePayment
  ? `<button class="btn sm" data-pay="${invoiceId}" data-seq="${seq ?? ''}">${t('payAmount', { amount: money(amount) })}</button>`
  : `<button class="btn sm frozen" data-paysoon="1" aria-disabled="true" title="${esc(t('paySoon'))}">${t('pay')} <small>· ${t('payComing')}</small></button>`);
const td = (label, html) => `<td data-l="${esc(label)}">${html}</td>`;
const p = (label, v, full) => `<div class="control-group${full ? ' full' : ''}"><span class="form-label">${label}</span><p>${v == null || v === '' ? '&nbsp;' : v}</p></div>`;
const box = (title, body, extra = '') => `<div class="box"><div class="dashboard-content-detail"><div class="title"><h3>${title}</h3>${extra}</div>${body}</div></div>`;

function sidebar(d) {
  const on = (k) => PAGE === k || (k === 'players' && PAGE === 'player') || (k === 'dashboard' && PAGE === 'profile');
  return `<aside><ul class="sidebar-navigation">${MENU.filter((k) => !(k === 'changePw' && ACTING)).map((k) => `<li><a class="${on(k) ? 'active' : ''}" data-go="${k}">${t(k)}</a></li>`).join('')}
      <li><a data-go="${ACTING ? 'close' : 'logout'}">${ACTING ? t('closeView') : t('logout')}</a></li></ul>
    <a class="alert --warning" data-go="wallet">${t('walletLine', { amount: money(d.wallet.balance) })}</a>
    ${d.owed.total > 0.005 ? `<a class="alert --danger" data-go="invoices">${t('toPayLine', { amount: money(d.owed.total) })}</a>` : ''}</aside>`;
}

function dashboardPage(d) {
  const o = d.owed, n = o.next;
  const owed = o.total > 0.005
    ? `<div class="cell ${o.overdue ? 'bad' : ''}"><div class="l">${t('stillToPay')}</div><div class="n">${money(o.total)}</div><div class="s">${t('payInfo')}</div></div>
       ${n ? `<div class="cell ${n.overdue ? 'bad' : ''}"><div class="l">${t('nextDue')}</div><div class="n">${money(n.amount)}</div>
         <div class="s">${n.of ? t('instOf', { seq: n.seq, of: n.of }) + ' · ' : ''}${esc(n.invoiceNumber)} — ${n.overdue ? t('overdueSince', { date: dmy(n.dueDate) }) : t('dueBy', { date: dmy(n.dueDate) })}</div></div>` : ''}`
    : `<div class="cell"><div class="l">${t('stillToPay')}</div><div class="n">${t('allPaid')}</div><div class="s">${t('thanks')}</div></div>`;
  const kids = d.children.map((k) => `<div class="cell"><div class="l">${esc(k.firstName)} · ${esc(k.category || '')}</div>
      <div class="s"><b>${esc(k.team || t('notPlaced'))}</b>${k.package ? ' · ' + esc(tr(k.package.label)) : ''}</div>
      <div class="s">${k.nextSession ? `${t('nextTraining')}: <b>${esc(when(k.nextSession.startsAt))}</b>` : esc(trDays(k.ownDays || k.schedule || ''))}</div>
      <div class="s"><button class="lnk" data-kid="${k.id}">${t('view')}</button></div></div>`).join('');
  const what = (x) => (x.of ? t('instOf', { seq: x.seq, of: x.of }) : t('payment'));
  const notes = d.notifications.map((x) => {
    const text = x.kind === 'OVERDUE' || x.kind === 'DUE_SOON' ? t('n_' + x.kind, { what: what(x), invoice: x.invoice, date: dmy(x.dueDate) })
      : x.kind === 'REPORT' ? t('n_REPORT', { child: x.child, term: tr(x.term) }) : t('n_EMAIL', { text: x.text });
    return `<li class="${x.kind === 'OVERDUE' ? 'bad' : ''}"><span>${esc(text)}</span><small>${dmy(x.at)}</small></li>`;
  }).join('');
  const g = d.parent;
  return `<div class="sum">${owed}</div>${kids ? `<div class="sum">${kids}</div>` : ''}
    ${box(t('news'), notes ? `<ul class="news">${notes}</ul>` : `<p class="note">${t('noNews')}</p>`)}
    ${box(t('accountDetails'), `<div class="default-form">${p(t('fullName'), esc(g.name))}${p(t('emailAddr'), esc(g.email))}${p(t('secEmail'), esc(g.secondaryEmail || ''))}
      ${p(t('mobile'), esc(g.mobile))}${p(t('nationality'), esc(g.nationality || ''))}${p(t('area'), esc([g.area, g.city, g.emirate].filter(Boolean).join(', ')))}
      ${p(t('address'), esc(g.address || ''), true)}</div><button class="btn" data-go="profile">${t('editProfile')}</button>`, `<span class="fc-grey small">${t('parentNo')}: ${esc(g.reference)}</span>`)}`;
}

function profilePage(d) {
  const g = d.parent;
  return box(t('profile'), `<div class="default-form">
      ${cg('pf-name', t('fullName'), 'autocomplete="name"', g.name)}
      <div class="control-group"><label class="form-label">${t('emailAddr')}</label><input value="${esc(g.email)}" disabled><span class="fc-grey small">${t('emailNote')}</span></div>
      ${cg('pf-x', t('secEmail'), 'type="email"', g.secondaryEmail || '')}${cg('pf-xn', t('whose'), '', g.secondaryEmailName || '')}
      ${cg('pf-mob', t('mobile'), 'type="tel" autocomplete="tel"', g.mobile)}
      <div class="control-group"><label class="form-label" for="pf-nat">${t('nationality')}</label><select id="pf-nat">${nationalityOptions(g.nationality)}</select></div>
      ${cg('pf-area', t('area'), '', g.area || '')}${cg('pf-addr', t('address'), '', g.address || '')}
    </div><button class="btn" id="pf-go">${t('update')}</button> <button class="btn ghost" data-go="dashboard">${t('cancel')}</button><div class="err" id="pf-err"></div>`);
}

function playersPage(d) {
  const rows = d.children.map((k, i) => `<tr>${td(t('sno'), i + 1)}${td(t('name'), esc(k.name))}${td(t('dob'), dmy(k.dob))}${td(t('category'), esc(k.category || '—'))}
      ${td(t('team'), esc(k.team || '—'))}${td(t('term'), k.package ? esc(tr(k.package.label)) : '—')}
      ${td(t('training'), esc(trDays(k.ownDays || k.schedule || '—')))}${td(t('actions'), `<button class="btn sm" data-kid="${k.id}">${t('view')}</button>`)}</tr>`).join('');
  return box(t('playersList'), `<div class="tbl"><table class="cards"><thead><tr><th>${t('sno')}</th><th>${t('name')}</th><th>${t('dob')}</th><th>${t('category')}</th><th>${t('team')}</th><th>${t('term')}</th><th>${t('training')}</th><th>${t('actions')}</th></tr></thead>
    <tbody>${rows}</tbody></table></div><p class="note" style="margin-top:14px">${t('viewOnly')}</p>`);
}

function playerPage(d) {
  const k = d.children.find((x) => x.id === KID);
  if (!k) return playersPage(d);
  const g = k.gender === 'FEMALE' ? t('female') : k.gender === 'MALE' ? t('male') : '';
  const details = `<div class="default-form">${p(t('playerName'), esc(k.name))}${p(t('gender'), g)}${p(t('dob'), dmy(k.dob))}${p(t('category'), esc(k.category || ''))}
      ${p(t('team'), esc(k.team || t('notPlaced')))}${p(t('coach'), esc(k.coach || ''))}${p(t('location'), esc(k.location || ''))}
      ${p(t('days'), esc(trDays(k.schedule || '')) + (k.ownDays ? ` <span class="fc-grey">(${t('ownDays')}: ${esc(trDays(k.ownDays))})</span>` : ''))}
      ${p(t('package'), k.package ? esc(tr(k.package.label)) + ' · ' + esc(k.package.season || '') : t('noTerm'))}${p(t('perWeekL'), k.package?.sessionsPerWeek ? perWeek(k.package.sessionsPerWeek) : '')}
      ${p(t('kitSize'), esc(k.kitSize || ''))}${p(t('nextTraining'), k.nextSession ? esc(when(k.nextSession.startsAt)) + (k.nextSession.place ? ' · ' + esc(k.nextSession.place) : '') : '')}</div>
      <button class="btn ghost" data-go="players">${t('back')}</button>`;
  const reps = k.reports.length ? `<div class="tbl"><table class="cards"><thead><tr><th>${t('term')}</th><th>${t('season')}</th><th>${t('action')}</th></tr></thead><tbody>
      ${k.reports.map((r) => `<tr>${td(t('term'), esc(tr(r.term || '')))}${td(t('season'), esc(r.season || ''))}${td(t('action'), `<button class="btn sm ghost" data-rep="${r.id}">${t('download')}</button>`)}</tr>`).join('')}</tbody></table></div>`
    : `<p class="note">${t('noReports')}</p>`;
  const docs = `<p class="note">${t('docHint')}</p><div class="tbl"><table class="cards"><thead><tr><th>${t('type')}</th><th>${t('status')}</th><th>${t('action')}</th></tr></thead><tbody>
      ${k.documents.map((x) => `<tr>${td(t('type'), t('doc_' + x.type))}${td(t('status'), x.id ? st('good', t('uploaded', { date: dmy(x.at) })) : st('warn', t('missing')))}
        ${td(t('action'), `<span class="acts">${x.id ? `<button class="btn sm ghost" data-doc="${x.id}">${t('view')}</button>` : ''}<label class="btn sm">${x.id ? t('replace') : t('upload')}<input type="file" accept="${x.type === 'PHOTO' ? 'image/*' : 'image/*,application/pdf'}" data-up="${k.id}" data-type="${x.type}"></label></span>`)}</tr>`).join('')}</tbody></table></div>`;
  return box(t('playerDetails'), details, `<span class="fc-grey small">${esc(k.reference)}</span>`) + box(t('reports'), reps) + box(t('documents'), docs);
}

function invoicesPage(d) {
  const rows = d.invoices.map((i) => `<tr>${td(t('invoiceNo'), esc(i.number))}${td(t('playerName2'), esc(i.children.join(', ') || '—'))}${td(t('termDetails'), esc(tr(i.what)) + `<div class="fc-grey small">${dmy(i.date)}</div>`)}
      ${td(t('status'), invSt(i.state) + (i.next && i.next.of ? `<div class="fc-grey small">${t('instOf', { seq: i.next.seq, of: i.next.of })}</div>` : ''))}
      ${td(t('amount'), money(i.total))}${td(t('paid'), money(i.paid))}${td(t('balance'), i.balance > 0.005 ? `<b>${money(i.balance)}</b>` : money(0))}
      ${td(t('action'), `<span class="acts">${i.balance > 0.005 ? payBtn(i.id, i.next ? i.next.amount : i.balance, i.next ? i.next.seq : null) : ''}<button class="btn sm ghost" data-pdf="${i.id}">${t('view')}</button><button class="btn sm ghost" data-pdf="${i.id}">${t('downloadInv')}</button></span>`)}</tr>`).join('');
  return box(t('invoiceList'), rows ? `<p class="note">${t('payInfo')}</p><div class="tbl"><table class="cards"><thead><tr><th>${t('invoiceNo')}</th><th>${t('playerName2')}</th><th>${t('termDetails')}</th><th>${t('status')}</th><th>${t('amount')}</th><th>${t('paid')}</th><th>${t('balance')}</th><th>${t('action')}</th></tr></thead>
    <tbody>${rows}</tbody></table></div>` : `<p class="note">${t('noInvoices')}</p>`);
}

function installmentsPage(d) {
  const plans = d.invoices.filter((i) => i.instalments.length);
  const rows = plans.flatMap((i) => i.instalments.map((v) => `<tr>${td(t('invoiceNo'), esc(i.number))}${td(t('playerName2'), esc(i.children.join(', ') || '—'))}
      ${td(t('instNo'), t('instOf', { seq: v.seq, of: i.instalments.length }))}${td(t('dueDate'), dmy(v.dueDate))}${td(t('amount'), money(v.amount))}
      ${td(t('balance'), v.state === 'PAID' || v.state === 'WAIVED' ? money(0) : money(v.remaining))}${td(t('status'), instSt(v.state))}
      ${td(t('action'), `<span class="acts">${v.state !== 'PAID' && v.state !== 'WAIVED' && v.remaining > 0.005 ? payBtn(i.id, v.remaining, v.seq) : ''}<button class="btn sm ghost" data-pdf="${i.id}">${t('download')}</button></span>`)}</tr>`)).join('');
  return box(t('instList'), rows ? `<p class="note">${t('instHint')}</p><div class="tbl"><table class="cards"><thead><tr><th>${t('invoiceNo')}</th><th>${t('playerName2')}</th><th>${t('instNo')}</th><th>${t('dueDate')}</th><th>${t('amount')}</th><th>${t('balance')}</th><th>${t('status')}</th><th>${t('action')}</th></tr></thead>
    <tbody>${rows}</tbody></table></div>` : `<p class="note">${t('noInst')}</p>`);
}

function walletPage(d) {
  const rows = d.wallet.entries.map((e) => `<tr>${td(t('date'), dmy(e.at))}${td(t('what'), esc(tr(e.what)) + (e.invoice ? ' · ' + esc(e.invoice) : ''))}
      ${td(t('credit'), e.type === 'CREDIT' ? money(e.amount) : '—')}${td(t('used'), e.type === 'CREDIT' ? '—' : money(e.amount))}</tr>`).join('');
  return box(t('walletT'), `<div class="sum"><div class="cell"><div class="l">${t('balanceNow')}</div><div class="n">${money(d.wallet.balance)}</div></div></div>
    ${rows ? `<div class="tbl"><table class="cards"><thead><tr><th>${t('date')}</th><th>${t('what')}</th><th>${t('credit')}</th><th>${t('used')}</th></tr></thead><tbody>${rows}</tbody></table></div>` : `<p class="note">${t('noWallet')}</p>`}`);
}

function passwordPage() {
  if (ACTING) return box(t('changePw'), `<p class="note">${t('actPwNo')}</p>`);
  return box(t('changePw'), `<p class="note">${t('pwRule')}</p><div class="default-form">${cg('c-cur', t('curPw'), 'type="password" autocomplete="current-password"')}<div></div>
      ${cg('c-new', t('newPassword'), 'type="password" autocomplete="new-password"')}${cg('c-new2', t('again'), 'type="password" autocomplete="new-password"')}</div>
    <button class="btn" id="c-go">${t('savePw')}</button><div class="err" id="c-err"></div>`);
}

function banner() {
  const a = DATA && DATA.actingAs;
  $('p-act').hidden = !a;
  if (a) $('p-act').innerHTML = `<span>${esc(t('acting', { staff: a.name, parent: DATA.parent.name, ref: DATA.parent.reference }))}</span>`;
}
function render() {
  const d = DATA;
  banner();
  const page = { dashboard: dashboardPage, profile: profilePage, players: playersPage, player: playerPage, invoices: invoicesPage, installments: installmentsPage, wallet: walletPage, changePw: passwordPage }[PAGE] || dashboardPage;
  $('p-view').innerHTML = `<h2>${t(TITLE[PAGE] || 'accountArea')}</h2><div class="acc">${sidebar(d)}<section>${page(d)}</section></div>`;
  wire();
}
function wire() {
  document.querySelectorAll('[data-go]').forEach((b) => b.addEventListener('click', (e) => { e.preventDefault(); go(b.dataset.go); }));
  document.querySelectorAll('[data-kid]').forEach((b) => b.addEventListener('click', () => { KID = b.dataset.kid; go('player'); }));
  document.querySelectorAll('[data-pdf]').forEach((b) => b.addEventListener('click', () => openFile(`/invoices/${b.dataset.pdf}/pdf`)));
  document.querySelectorAll('[data-rep]').forEach((b) => b.addEventListener('click', () => openFile(`/reports/${b.dataset.rep}/pdf`)));
  document.querySelectorAll('[data-doc]').forEach((b) => b.addEventListener('click', () => openFile(`/documents/${b.dataset.doc}`)));
  document.querySelectorAll('[data-up]').forEach((inp) => inp.addEventListener('change', () => upload(inp)));
  document.querySelectorAll('[data-paysoon]').forEach((b) => b.addEventListener('click', () => toast(t('paySoon'))));
  document.querySelectorAll('[data-pay]').forEach((b) => b.addEventListener('click', () => toast(t('paySoon'))));
  const pf = $('pf-go'); if (pf) pf.addEventListener('click', saveProfile);
  const cp = $('c-go'); if (cp) cp.addEventListener('click', () => changePassword());
}
function go(page) {
  if (page === 'logout') { save(null); return loginView(); }
  if (page === 'close') { save(null); window.close(); return loginView(); }
  PAGE = page; try { sessionStorage.setItem('ll-parent-page', page); if (KID) sessionStorage.setItem('ll-parent-kid', KID); } catch {}
  render(); window.scrollTo(0, 0);
}

/** Nationalities from the country codes, named in the page's language; the English name is what is saved. */
const CODES = 'AE SA KW QA BH OM EG JO LB SY IQ PS YE SD LY TN DZ MA MR SO DJ KM IN PK BD LK NP AF IR TR GB IE US CA AU NZ ZA NG KE GH ET UG TZ FR DE ES IT PT NL BE CH AT SE NO DK FI PL CZ RO GR HU UA RU BY RS HR BA AL MK BG SI SK LT LV EE PH ID MY SG TH VN CN JP KR HK TW KZ UZ AZ AM GE BR AR MX CO CL PE VE UY EC CU'.split(' ');
function nationalityOptions(current) {
  let en, here; try { en = new Intl.DisplayNames(['en'], { type: 'region' }); here = new Intl.DisplayNames([LANG], { type: 'region' }); } catch { en = here = { of: (c) => c }; }
  const list = CODES.map((c) => ({ v: en.of(c), l: here.of(c) })).sort((a, b) => a.l.localeCompare(b.l, LANG));
  const has = !current || list.some((x) => x.v === current);
  return `<option value="">—</option>${has ? '' : `<option selected>${esc(current)}</option>`}${list.map((x) => `<option value="${esc(x.v)}" ${x.v === current ? 'selected' : ''}>${esc(x.l)}</option>`).join('')}`;
}

async function saveProfile() {
  const v = (id) => $(id).value.trim();
  const body = { fullName: v('pf-name'), mobile: v('pf-mob'), secondaryEmail: v('pf-x') || null, secondaryEmailName: v('pf-xn') || null,
    nationality: v('pf-nat') || null, area: v('pf-area') || null, address: v('pf-addr') || null };
  $('pf-go').disabled = true; $('pf-err').textContent = '';
  try { await api('/profile', { method: 'PATCH', body: JSON.stringify(body) }); toast(t('saved')); DATA = await api('/home'); go('dashboard'); }
  catch (e) { $('pf-err').textContent = e.message; if ($('pf-go')) $('pf-go').disabled = false; }
}

/** Photos are shrunk in the browser (longest side 1600 px, about 250 KB) before they are sent. */
async function shrink(file) {
  if (!/^image\/(jpeg|png|webp)$/.test(file.type)) return null;
  const img = await new Promise((ok, bad) => { const i = new Image(); i.onload = () => ok(i); i.onerror = bad; i.src = URL.createObjectURL(file); });
  const s = Math.min(1, 1600 / Math.max(img.width, img.height));
  const c = document.createElement('canvas'); c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  let q = 0.85, out = c.toDataURL('image/jpeg', q);
  while (out.length > 340000 && q > 0.4) { q -= 0.15; out = c.toDataURL('image/jpeg', q); }
  return out;
}
async function upload(inp) {
  const file = inp.files && inp.files[0]; if (!file) return;
  try {
    let dataUrl = await shrink(file);
    if (!dataUrl) {
      if (file.size > 1500000) { toast(t('docHint')); return; }
      dataUrl = await new Promise((ok, bad) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = bad; r.readAsDataURL(file); });
    }
    await api('/documents', { method: 'POST', body: JSON.stringify({ playerId: inp.dataset.up, type: inp.dataset.type, fileName: file.name, dataUrl }) });
    toast(t('uploadedOk')); DATA = await api('/home'); render();
  } catch (e) { toast(e.message); }
}

async function route() {
  // The emailed reset link: take the code out of the address bar straight away, then show the form.
  const m = /^#reset=([A-Za-z0-9_-]{20,100})$/.exec(location.hash);
  if (m) { history.replaceState(null, '', location.pathname); save(null); return resetView(m[1]); }
  // Staff account switch: the admin opens #act=<30-minute sign-in>, taken out of the address bar at once.
  const a = /^#act=([A-Za-z0-9._-]{20,2000})$/.exec(location.hash);
  if (a) { history.replaceState(null, '', location.pathname); save(a[1], false, true); PAGE = 'dashboard'; }
  else { try { PAGE = sessionStorage.getItem('ll-parent-page') || PAGE; KID = sessionStorage.getItem('ll-parent-kid'); } catch {} }
  if (!TOKEN) return loginView();
  if (MUST) return firstPasswordView();
  try { DATA = await api('/home'); ACTING = !!DATA.actingAs; render(); }
  catch (e) {
    if (e.status === 401) { save(null); return loginView(t('again2')); }
    if (e.status === 403 && e.body?.error === 'PasswordChangeRequired') { MUST = true; return firstPasswordView(); }
    $('p-view').innerHTML = `<div class="box"><div class="dashboard-content-detail"><b>${t('wrong')}</b><p class="note">${esc(e.message)}</p></div></div>`;
  }
}

$('p-lang').addEventListener('click', () => {
  LANG = LANG === 'ar' ? 'en' : 'ar'; try { localStorage.setItem('ll-lang', LANG); } catch {}
  applyLang(); if (DATA && TOKEN && !MUST) render(); else route();
});
applyLang();
route();
