import { createContext, ReactNode, useContext, useEffect, useState } from "react";

export type Lang = "ar" | "en";

const T = {
  appName: { ar: "الإرشاد الأكاديمي", en: "Academic Advising" },
  faculty: { ar: "كلية الصيدلة · جامعة شرق بورسعيد الأهلية", en: "Faculty of Pharmacy · East Port Said National University" },
  signIn: { ar: "تسجيل الدخول", en: "Sign in" },
  signOut: { ar: "خروج", en: "Sign out" },
  login: { ar: "الرقم التعريفي أو اسم الدخول", en: "Student ID or login" },
  password: { ar: "كلمة السر", en: "Password" },
  loginHint: { ar: "الطالب: الرقم التعريفي، وكلمة السر أول مرة هي الرقم القومي.", en: "Students: your ID; the first password is your national ID." },
  badLogin: { ar: "بيانات الدخول غير صحيحة.", en: "Wrong login or password." },
  tooManyLogins: { ar: "ضغط كبير على تسجيل الدخول من نفس الشبكة. استنى دقيقة وجرّب تاني، أو ادخل من بيانات الموبايل.", en: "Too many sign-ins from this network. Wait a minute and try again, or use mobile data." },
  loginUnavailable: { ar: "تعذّر الاتصال بالخادم. جرّب تاني بعد شوية.", en: "Could not reach the server. Please try again shortly." },
  firstTitle: { ar: "أهلاً بك! اختر كلمة السر", en: "Welcome! Choose your password" },
  firstBody: {
    ar: "كلمة السر الحالية هي رقمك القومي، وهو رقم يعرفه آخرون. ننصحك بتغييرها، ويمكنك الإبقاء عليها.",
    en: "Your current password is your national ID, which other people may know. We recommend changing it; you may keep it.",
  },
  newPassword: { ar: "كلمة السر الجديدة (8 أحرف على الأقل)", en: "New password (at least 8 characters)" },
  repeatPassword: { ar: "أعد كتابة كلمة السر", en: "Repeat the password" },
  change: { ar: "غيّر كلمة السر", en: "Change password" },
  keep: { ar: "احتفظ بالحالية", en: "Keep current password" },
  mismatch: { ar: "كلمتا السر غير متطابقتين.", en: "Passwords do not match." },
  tooShort: { ar: "كلمة السر أقصر من 8 أحرف.", en: "Password is shorter than 8 characters." },
  myAdvisors: { ar: "مرشدوك الأكاديميون", en: "Your academic advisors" },
  group: { ar: "المجموعة", en: "Group" },
  myQuestions: { ar: "أسئلتي ورسائلي", en: "My questions" },
  newQuestion: { ar: "سؤال جديد لمرشدك", en: "New question for your advisor" },
  navRequests: { ar: "طلباتي", en: "My requests" },
  navMore: { ar: "المزيد", en: "More" },
  newRequest: { ar: "طلب جديد", en: "New request" },
  chooseType: { ar: "محتاج إيه من مرشدك؟", en: "What do you need from your advisor?" },
  typeQuestionDesc: { ar: "أي استفسار أو مشكلة تانية", en: "Any other question or problem" },
  typeAbsenceDesc: { ar: "غياب محاضرة أو سكشن أو معمل، لمادة أو أكتر", en: "Missed a lecture, section or lab, for one or more courses" },
  typeRegradeDesc: { ar: "عايز تراجع ورقة الميدتيرم في مادة أو أكتر", en: "Ask to review your midterm paper in one or more courses" },
  hello: { ar: "أهلاً", en: "Hi" },
  latestRequests: { ar: "آخر طلباتك", en: "Your latest requests" },
  seeAll: { ar: "عرض الكل", en: "See all" },
  stOpenAdvisor: { ar: "محتاج رد", en: "Needs reply" },
  noRequestsYet: { ar: "لسه مبعتش أي طلب", en: "No requests yet" },
  noRequestsHint: { ar: "ابعت أول طلب لمرشدك، والرد هيوصلك هنا.", en: "Send your first request; the reply will appear here." },
  inboxEmpty: { ar: "مفيش طلبات هنا دلوقتي", en: "Nothing here right now" },
  inboxEmptyHint: { ar: "أي طلب جديد من طلاب مجموعتك هيظهر هنا.", en: "New requests from your groups will appear here." },
  details: { ar: "تفاصيل الطلب", en: "Request details" },
  sendRequest: { ar: "إرسال الطلب", en: "Send request" },
  sentOk: { ar: "اتبعت لمرشدك. هيوصلك إشعار لما يرد.", en: "Sent to your advisor. You will be notified of the reply." },
  writeMessage: { ar: "اكتب رسالة", en: "Write a message" },
  pickCoursesFirst: { ar: "قبل الطلب ده، اختار المواد اللي مسجلها الترم ده.", en: "Before this request, pick the courses you are registered in this term." },
  account: { ar: "الحساب", en: "Account" },
  appSection: { ar: "التطبيق", en: "App" },
  language: { ar: "اللغة", en: "Language" },
  langName: { ar: "العربية", en: "English" },
  unreadCount: { ar: "رد جديد", en: "new reply" },
  rowN: { ar: "مادة", en: "Course" },
  options: { ar: "خيارات", en: "Options" },
  closeDone: { ar: "إغلاق الطلب", en: "Close request" },
  closedByAdvisor: { ar: "الطلب ده اتقفل. لو محتاج حاجة تانية ابعت طلب جديد.", en: "This request is closed. Send a new request if you need anything else." },
  today: { ar: "النهارده", en: "Today" },
  yesterday: { ar: "امبارح", en: "Yesterday" },
  officeHoursCta: { ar: "احجز ساعة مكتبية", en: "Book office hours" },
  typeFilter: { ar: "نوع الطلب", en: "Request type" },
  sectionType: { ar: "سكشن", en: "Section" },
  deleteMessage: { ar: "مسح الرسالة", en: "Delete message" },
  deleteThread: { ar: "مسح المحادثة كلها", en: "Delete whole conversation" },
  confirmDeleteMessage: { ar: "تمسح الرسالة دي نهائيًا؟ مش هتقدر ترجعها.", en: "Delete this message permanently? This cannot be undone." },
  confirmDeleteThread: { ar: "تمسح المحادثة كلها برسايلها وتفاصيل الطلب نهائيًا؟ مش هتقدر ترجعها.", en: "Delete the whole conversation, its messages and request details permanently? This cannot be undone." },
  courseStaff: { ar: "منسقو موادك", en: "Your course staff" },
  courseStaffEmpty: { ar: "اختار موادك من \"موادي\" عشان يظهرلك منسق كل مادة ومنسق الغياب.", en: "Pick your courses in \"My courses\" to see each course's coordinator and attendance coordinator." },
  courseCoordinator: { ar: "منسق المادة", en: "Course coordinator" },
  attendanceCoordinator: { ar: "منسق الغياب", en: "Attendance coordinator" },
  weekPick: { ar: "اختار الأسبوع", en: "Pick the week" },
  kindQuestion: { ar: "سؤال عام", en: "General question" },
  kindAbsence: { ar: "غياب", en: "Absence" },
  installApp: { ar: "تثبيت التطبيق", en: "Install app" },
  installIOS: { ar: "على الآيفون: اضغط زرار المشاركة ⬆️ ثم \"إضافة إلى الشاشة الرئيسية\".", en: "On iPhone: tap Share ⬆️ then \"Add to Home Screen\"." },
  installMenu: { ar: "من قائمة المتصفح اختار \"تثبيت التطبيق\" أو \"إضافة إلى الشاشة الرئيسية\".", en: "From the browser menu choose \"Install app\" or \"Add to Home screen\"." },
  enableNotify: { ar: "تفعيل الإشعارات", en: "Turn on notifications" },
  notifyOn: { ar: "الإشعارات اشتغلت على الجهاز ده.", en: "Notifications are on for this device." },
  notifyDenied: { ar: "الإشعارات مقفولة من إعدادات المتصفح. افتحها من إعدادات الموقع.", en: "Notifications are blocked in the browser settings for this site." },
  notifyIOS: { ar: "على الآيفون لازم تثبّت التطبيق على الشاشة الرئيسية الأول، وبعدين تفعّل الإشعارات من جوه التطبيق.", en: "On iPhone, add the app to the Home Screen first, then turn on notifications inside it." },
  notifyUnsupported: { ar: "المتصفح ده مش بيدعم الإشعارات.", en: "This browser does not support notifications." },
  retentionNote: { ar: "المحادثات بتتمسح تلقائيًا بعد 30 يوم من آخر رسالة.", en: "Conversations are deleted automatically 30 days after the last message." },
  kindAll: { ar: "كل الأنواع", en: "All types" },
  exportCsv: { ar: "تصدير Excel", en: "Export to Excel" },
  exportCapped: { ar: "اتصدّر أول 5000 صف بس. اختار مجموعة واحدة عشان تصدّر الباقي.", en: "Only the first 5000 rows were exported. Pick one group to export the rest." },
  nothingToExport: { ar: "مفيش طلبات للتصدير.", en: "Nothing to export." },
  kindRegrade: { ar: "إعادة تصحيح ميدتيرم", en: "Midterm regrade" },
  regradeComment: { ar: "تعليقك (سبب طلب إعادة التصحيح)", en: "Your comment (why you ask for a regrade)" },
  regradeRows: { ar: "مواد إعادة التصحيح", en: "Courses to regrade" },
  navMyCourses: { ar: "موادي", en: "My courses" },
  myCoursesTitle: { ar: "المواد اللي انت مسجلها الترم ده", en: "Courses you are registered in this term" },
  myCoursesIntro: { ar: "اختار كل المواد اللي مسجلها (حتى لو من سنة تانية). هتظهرلك في طلبات الغياب وإعادة التصحيح. تقدر تعدلها بعدين من \"موادي\".", en: "Tick every course you are registered in (even from another year). They are used in absence and regrade requests. You can change them later from \"My courses\"." },
  myYear: { ar: "سنتك", en: "your year" },
  saveCourses: { ar: "حفظ المواد", en: "Save courses" },
  pickOneCourse: { ar: "اختار مادة واحدة على الأقل.", en: "Pick at least one course." },
  noRegistered: { ar: "مفيش مواد مسجلة. اختار موادك من صفحة \"موادي\".", en: "No registered courses. Pick yours on the \"My courses\" page." },
  absenceCourse: { ar: "المادة", en: "Course" },
  absenceType: { ar: "النوع", en: "Type" },
  absenceWeek: { ar: "الأسبوع", en: "Week" },
  lecture: { ar: "محاضرة", en: "Lecture" },
  lab: { ar: "معمل", en: "Lab" },
  addRow: { ar: "إضافة مادة", en: "Add a course" },
  removeRow: { ar: "حذف", en: "Remove" },
  absenceComment: { ar: "تعليقك (سبب الغياب أو أي تفاصيل)", en: "Your comment (reason or details)" },
  noCourses: { ar: "لا توجد مواد مسجّلة لسنتك بعد. تواصل مع مرشدك بسؤال عام.", en: "No courses are listed for your year yet. Send a general question instead." },
  duplicateRow: { ar: "في صف مكرر (نفس المادة والنوع والأسبوع).", en: "A row is repeated (same course, type and week)." },
  absenceRows: { ar: "تفاصيل الغياب", en: "Absence details" },
  adminCourses: { ar: "المواد", en: "Courses" },
  courseName: { ar: "اسم المادة", en: "Course name" },
  add: { ar: "إضافة", en: "Add" },
  confirmDeleteCourse: { ar: "حذف المادة من القائمة؟ الطلبات القديمة لن تتأثر.", en: "Remove this course from the list? Old requests are kept." },
  subject: { ar: "الموضوع", en: "Subject" },
  message: { ar: "الرسالة", en: "Message" },
  send: { ar: "إرسال", en: "Send" },
  noThreads: { ar: "لا توجد رسائل بعد.", en: "No messages yet." },
  open: { ar: "بانتظار الرد", en: "Waiting for reply" },
  answered: { ar: "تم الرد", en: "Answered" },
  closed: { ar: "مغلق", en: "Closed" },
  closeThread: { ar: "إغلاق المحادثة", en: "Close conversation" },
  reopen: { ar: "إعادة فتح", en: "Reopen" },
  back: { ar: "رجوع", en: "Back" },
  me: { ar: "أنا", en: "Me" },
  advisor: { ar: "المرشد", en: "Advisor" },
  student: { ar: "الطالب", en: "Student" },
  closedNote: { ar: "المحادثة مغلقة. ابدأ سؤالاً جديداً إذا احتجت.", en: "This conversation is closed. Start a new question if needed." },
  inbox: { ar: "رسائل الطلاب", en: "Student messages" },
  all: { ar: "الكل", en: "All" },
  refresh: { ar: "تحديث", en: "Refresh" },
  announcements: { ar: "إعلانات المجموعة", en: "Group announcements" },
  noAnnouncements: { ar: "لا توجد إعلانات.", en: "No announcements." },
  loading: { ar: "جارٍ التحميل…", en: "Loading…" },
  error: { ar: "حدث خطأ، حاول مرة أخرى.", en: "Something went wrong, please try again." },
  retry: { ar: "حاول مرة أخرى", en: "Try again" },
  // step 7 (admin)
  navAdmin: { ar: "الإدارة", en: "Admin" },
  adminThreads: { ar: "كل المحادثات", en: "All conversations" },
  loadMore: { ar: "عرض المزيد", en: "Load more" },
  lastAdvisor: { ar: "هذا آخر مرشد للمجموعة؛ سيصبح طلابها بدون مرشد ولن يرى رسائلهم غير الإدارة. متابعة؟", en: "This is the group's last advisor; its students will have no advisor and only the admin will see their messages. Continue?" },
  adminStudents: { ar: "الطلاب", en: "Students" },
  adminGroups: { ar: "المجموعات والمرشدون", en: "Groups & advisors" },
  adminDuties: { ar: "المهام", en: "Duties" },
  nationalId: { ar: "الرقم القومي", en: "National ID" },
  mobile: { ar: "الموبايل", en: "Mobile" },
  active: { ar: "نشط", en: "Active" },
  inactive: { ar: "غير نشط", en: "Inactive" },
  deactivate: { ar: "إيقاف الحساب", en: "Deactivate" },
  activate: { ar: "تفعيل الحساب", en: "Activate" },
  moveTo: { ar: "نقل إلى مجموعة", en: "Move to group" },
  move: { ar: "نقل", en: "Move" },
  resetToNid: { ar: "إعادة كلمة السر إلى الرقم القومي", en: "Reset password to national ID" },
  resetTo: { ar: "تعيين كلمة سر جديدة", en: "Set a new password" },
  resetDone: { ar: "تمت إعادة التعيين. سيُطلب من المستخدم الاختيار عند الدخول.", en: "Done. The user will be asked to choose on next sign-in." },
  saved: { ar: "تم الحفظ.", en: "Saved." },
  addAdvisor: { ar: "إضافة مرشد", en: "Add advisor" },
  remove: { ar: "إزالة", en: "Remove" },
  coordinator: { ar: "المنسق", en: "Coordinator" },
  ta: { ar: "المعيد", en: "TA" },
  unassigned: { ar: "بدون معيد", en: "No TA" },
  onlyUnassigned: { ar: "الجلسات بدون معيد فقط", en: "Only sessions without a TA" },
  staffLogin: { ar: "اسم دخول الموظف (لإعادة كلمة السر)", en: "Staff login (for password reset)" },
  typeToSearch: { ar: "اكتب حرفين على الأقل للبحث", en: "Type at least 2 characters" },
  // step 6
  navInbox: { ar: "الرسائل", en: "Messages" },
  navGroup: { ar: "مجموعتي", en: "My group" },
  navDuties: { ar: "مهامي", en: "My duties" },
  navOfficeHours: { ar: "الساعات المكتبية", en: "Office hours" },
  navHome: { ar: "الرئيسية", en: "Home" },
  search: { ar: "ابحث بالاسم أو الرقم", en: "Search by name or ID" },
  students: { ar: "الطلاب", en: "Students" },
  studentsCount: { ar: "عدد الطلاب", en: "Students" },
  notes: { ar: "ملاحظات المرشد (لا يراها الطالب)", en: "Advisor notes (hidden from the student)" },
  addNote: { ar: "أضف ملاحظة", en: "Add note" },
  noNotes: { ar: "لا توجد ملاحظات.", en: "No notes." },
  delete: { ar: "حذف", en: "Delete" },
  confirmDelete: { ar: "تأكيد الحذف؟", en: "Delete this?" },
  conversations: { ar: "محادثات الطالب", en: "Student's conversations" },
  newAnnouncement: { ar: "إعلان جديد للمجموعة", en: "New group announcement" },
  title: { ar: "العنوان", en: "Title" },
  post: { ar: "نشر", en: "Post" },
  workload: { ar: "العبء الأسبوعي", en: "Weekly workload" },
  teachingLoad: { ar: "إجمالي التدريس", en: "Teaching load" },
  tutorials: { ar: "السكاشن", en: "Tutorials" },
  labs: { ar: "المعامل", en: "Practical labs" },
  attendanceDuty: { ar: "مناوبات أخذ الحضور", en: "Lecture attendance duty" },
  coordination: { ar: "تنسيق أعمال المقررات", en: "Coursework coordination" },
  coordinationDuties: {
    ar: "١) أعمال المقرر ٢) رفع المحاضرات والسكاشن على EPNU Unihub ٣) إعداد كشوف الدرجات حسب تعليمات منسق المقرر ٤) طباعة وتنظيم امتحانات الميدترم والعملي",
    en: "1) Coursework activities 2) Uploading lectures and tutorials on EPNU Unihub 3) Mark-list preparation per the course coordinator 4) Printing & organizing midterm and practical tests",
  },
  special: { ar: "مهام خاصة", en: "Special duties" },
  hoursWeek: { ar: "ساعة/أسبوع", en: "h/week" },
  day: { ar: "اليوم", en: "Day" },
  time: { ar: "الوقت", en: "Time" },
  course: { ar: "المقرر", en: "Course" },
  section: { ar: "السكشن", en: "Section" },
  week: { ar: "الأسبوع", en: "Week" },
  room: { ar: "المعمل", en: "Lab" },
  cohort: { ar: "الفرقة", en: "Cohort" },
  lectures: { ar: "المحاضرات", en: "Lectures" },
  noDuties: { ar: "لا توجد مهام مسجلة لك في جداول الكلية.", en: "No duties are listed for you in the faculty schedules." },
  labNote: { ar: "المجموعتان A وB بالتبادل أسبوعياً؛ الحصة ساعتان.", en: "Groups A and B alternate weekly; each session is 2 h." },
  addSlot: { ar: "إضافة موعد", en: "Add a slot" },
  date: { ar: "التاريخ", en: "Date" },
  from: { ar: "من", en: "From" },
  to: { ar: "إلى", en: "To" },
  location: { ar: "المكان", en: "Location" },
  capacity: { ar: "عدد الطلاب في الموعد", en: "Students per slot" },
  mySlots: { ar: "مواعيدي القادمة", en: "My upcoming slots" },
  noSlots: { ar: "لا توجد مواعيد قادمة.", en: "No upcoming slots." },
  booked: { ar: "محجوز", en: "Booked" },
  book: { ar: "احجز", en: "Book" },
  cancelBooking: { ar: "إلغاء الحجز", en: "Cancel booking" },
  full: { ar: "مكتمل", en: "Full" },
  myBooking: { ar: "حجزك", en: "Your booking" },
  noteOptional: { ar: "سبب الزيارة (اختياري)", en: "Reason for the visit (optional)" },
  slotTimeError: { ar: "وقت النهاية يجب أن يكون بعد البداية، والموعد في المستقبل.", en: "End must be after start, and the slot in the future." },
  advisorSlots: { ar: "مواعيد مرشديك المتاحة", en: "Your advisors' available slots" },
  places: { ar: "أماكن متاحة", en: "places left" },
  placeOne: { ar: "مكان واحد متاح", en: "1 place left" },
  confirmDeleteSlot: { ar: "هذا الموعد عليه حجوزات وسيتم إلغاؤها. احذف؟", en: "This slot has bookings; they will be cancelled. Delete?" },
  cairoTime: { ar: "الأوقات بتوقيت القاهرة", en: "Times are Cairo time" },
  notFound: { ar: "هذه المحادثة غير موجودة أو ليست لك.", en: "This conversation does not exist or is not yours." },
  confirmClose: { ar: "إغلاق المحادثة؟ لن تستطيع إعادة فتحها، ويمكنك بدء سؤال جديد.", en: "Close this conversation? You cannot reopen it; you can start a new question." },
  pwChangedFinish: { ar: "تم تغيير كلمة السر، لكن لم نتمكن من إكمال الخطوة. اضغط «متابعة».", en: "Your password was changed, but we could not finish. Press Continue." },
  continue: { ar: "متابعة", en: "Continue" },
  switchLang: { ar: "التبديل إلى الإنجليزية", en: "Switch to Arabic" },
  reply: { ar: "ردّك", en: "Your reply" },
  noProfile: { ar: "حسابك غير مفعّل بعد. تواصل مع إدارة الإرشاد.", en: "Your account is not active yet. Contact the advising office." },
} as const;

export type Key = keyof typeof T;

const Ctx = createContext<{ lang: Lang; setLang: (l: Lang) => void; t: (k: Key) => string }>({
  lang: "ar",
  setLang: () => {},
  t: (k) => T[k].ar,
});

function stored(): Lang {
  try {
    return localStorage.getItem("lang") === "en" ? "en" : "ar";
  } catch {
    return "ar";
  }
}

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(stored);
  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === "ar" ? "rtl" : "ltr";
    document.title = `${T.appName[lang]} | ${lang === "ar" ? "كلية الصيدلة" : "Faculty of Pharmacy"}`;
  }, [lang]);
  const setLang = (l: Lang) => {
    setLangState(l);
    try {
      localStorage.setItem("lang", l);
    } catch {
      /* storage blocked: keep in memory */
    }
  };
  return <Ctx.Provider value={{ lang, setLang, t: (k) => T[k][lang] }}>{children}</Ctx.Provider>;
}

export const useI18n = () => useContext(Ctx);

// All times are faculty time (Cairo), whatever the device's own time zone is.
export const TZ = "Africa/Cairo";
const loc = (lang: Lang) => (lang === "ar" ? "ar-EG" : "en-GB");
export function fmtDate(iso: string, lang: Lang) {
  return new Date(iso).toLocaleString(loc(lang), { dateStyle: "medium", timeStyle: "short", timeZone: TZ });
}
export function fmtTime(iso: string, lang: Lang) {
  return new Date(iso).toLocaleTimeString(loc(lang), { timeStyle: "short", timeZone: TZ });
}
/** "2026-12-01" + "10:00" read as Cairo wall-clock time -> UTC ISO string (handles Egypt's summer time). */
export function cairoToISO(date: string, time: string): string {
  const [y, mo, d] = date.split("-").map(Number);
  const [h, mi] = time.split(":").map(Number);
  const asUTC = Date.UTC(y, mo - 1, d, h, mi);
  const offsetAt = (ms: number) => {
    const p = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone: TZ, hourCycle: "h23", year: "numeric",
      month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }).formatToParts(new Date(ms)).map((x) => [x.type, x.value]));
    return Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute) - ms;
  };
  const first = asUTC - offsetAt(asUTC);
  return new Date(asUTC - offsetAt(first)).toISOString();
}
