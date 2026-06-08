import { createContext, useContext, useState, useEffect, type ReactNode } from "react";

type Language = "th" | "en";

interface Translations {
  // Navigation
  dashboard: string;
  userManagement: string;
  schedule: string;
  leaveRequest: string;
  attendanceLogs: string;
  settings: string;
  logout: string;
  menu: string;
  
  // Roles
  admin: string;
  student: string;
  teacher: string;
  
  // Common
  save: string;
  saving: string;
  cancel: string;
  add: string;
  edit: string;
  delete: string;
  actions: string;
  search: string;
  loading: string;
  noData: string;
  confirm: string;
  close: string;
  submit: string;
  submitting: string;
  person: string;
  people: string;
  items: string;
  total: string;
  all: string;
  clearFilter: string;
  showing: string;
  preview: string;
  notSpecified: string;
  none: string;
  
  // Dashboard - Admin
  adminDashboard: string;
  totalStudents: string;
  totalTeachers: string;
  pendingLeaves: string;
  todayLogins: string;
  recentLogins: string;
  noLoginHistory: string;
  
  // Dashboard - Student
  myInfo: string;
  myProgress: string;
  classSession: string;
  remainingSessions: string;
  noStudentData: string;
  contactAdminToRegister: string;
  classStartingSoon: string;
  attendanceRecorded: string;
  alreadyRecordedToday: string;
  outsideClassWindow: string;
  allClassesCompleted: string;
  sessionRecorded: string;
  assignedTeacher: string;
  locatedAt: string;
  age: string;
  years: string;
  studyEvery: string;
  atTime: string;
  enterClassroom: string;
  classroomLink: string;
  clickLinkToEnter: string;
  noClassroomLink: string;
  contactLine: string;
  requestLeave: string;
  noteFromAdmin: string;
  paymentQrCode: string;
  
  // Dashboard - Teacher
  noTeacherData: string;
  studentsTeaching: string;
  noStudentsAssigned: string;
  enterTeachingRoom: string;
  myMeetLink: string;
  myMeetLinkDescription: string;
  noMeetLinkSet: string;
  requestTeachingLeave: string;
  session: string;
  remaining: string;
  
  // User Management
  students: string;
  teachers: string;
  addStudent: string;
  addTeacher: string;
  editStudent: string;
  editTeacher: string;
  fullName: string;
  nickname: string;
  location: string;
  selectTeacher: string;
  googleMeetLink: string;
  deleteConfirm: string;
  deleteConfirmStudent: string;
  deleteConfirmTeacher: string;
  noStudents: string;
  noTeachers: string;
  
  // Schedule
  scheduleTitle: string;
  teachingSchedule: string;
  studySchedule: string;
  manageSchedule: string;
  mySchedule: string;
  scheduleDay: string;
  scheduleTime: string;
  selectDay: string;
  totalClasses: string;
  completedClasses: string;
  noScheduleSet: string;
  sessionOf: string;
  currentClass: string;
  studyDays: string;
  clickToAdd: string;
  teacherScheduleMenu: string;
  studentScheduleMenu: string;
  classReportsMenu: string;
  editSlot: string;
  editScheduleSlot: string;
  slotDetails: string;
  studentsInSlot: string;
  removeFromSlot: string;
  addToSlot: string;
  changeDay: string;
  changeTime: string;
  changeTeacher: string;
  noChanges: string;
  confirmChanges: string;
  
  // Days of week
  monday: string;
  tuesday: string;
  wednesday: string;
  thursday: string;
  friday: string;
  saturday: string;
  sunday: string;
  
  // Leave Request
  leaveManagement: string;
  submitLeave: string;
  newLeave: string;
  leaveDate: string;
  classDate: string;
  dateToLeave: string;
  reason: string;
  reasonPlaceholder: string;
  status: string;
  pending: string;
  approved: string;
  rejected: string;
  approve: string;
  reject: string;
  noLeaveRequests: string;
  noResults: string;
  leaveSubmitted: string;
  submittedOn: string;
  requestStudentLeave: string;
  reviewNote: string;
  reviewNotePlaceholder: string;
  addReviewNote: string;
  confirmApprove: string;
  confirmReject: string;
  adminReviewNote: string;
  requestTeacherLeave: string;
  leaveRequestOn: string;
  leaveNotifications: string;
  noNewNotifications: string;
  markAsRead: string;
  markAllAsRead: string;
  teacherOnLeave: string;
  studentOnLeave: string;
  deleteConfirmLeave: string;
  deleteConfirmCompletion: string;
  deleteConfirmCheckin: string;
  
  // Attendance
  loginHistory: string;
  filterByDate: string;
  
  // Settings
  systemSettings: string;
  lineIdLabel: string;
  lineIdDescription: string;
  qrCodeLabel: string;
  qrCodeDescription: string;
  meetLinkLabel: string;
  meetLinkDescription: string;
  adminNoteLabel: string;
  adminNoteDescription: string;
  adminNotePlaceholder: string;
  balloonMessageLabel: string;
  balloonMessageDescription: string;
  balloonMessagePlaceholder: string;
  
  // Auth
  login: string;
  loggingIn: string;
  register: string;
  registering: string;
  email: string;
  password: string;
  confirmPassword: string;
  alreadyHaveAccount: string;
  dontHaveAccount: string;
  loginDescription: string;
  registerDescription: string;
  userType: string;
  selectType: string;
  teachingLocation: string;
  teachingLocationPlaceholder: string;
  waitingApproval: string;
  adminLogin: string;
  studentTeacherLogin: string;
  enterCode: string;
  codePlaceholder: string;
  codeNotFound: string;
  accountNotActive: string;
  
  // Errors & Messages
  error: string;
  success: string;
  pleaseEnterName: string;
  pleaseFillAllFields: string;
  passwordMismatch: string;
  passwordMinLength: string;
  pleaseEnterLocation: string;
  addedSuccessfully: string;
  updatedSuccessfully: string;
  deletedSuccessfully: string;
  savedSuccessfully: string;
  loginSuccess: string;
  loginFailed: string;
  registerSuccess: string;
  registerFailed: string;
  invalidCredentials: string;
  invalidEmail: string;
  tooManyAttempts: string;
  emailInUse: string;
  weakPassword: string;
  
  // Placeholders
  emailPlaceholder: string;
  meetLinkPlaceholder: string;
  qrCodePlaceholder: string;
  lineIdPlaceholder: string;
  qrCodeAlt: string;
  
  // File Upload
  uploadImage: string;
  chooseFile: string;
  removeImage: string;
  orEnterUrl: string;
  imageTooLarge: string;
  invalidImageFormat: string;
  profileImage: string;
  uploadPhoto: string;
  remove: string;

  // Class Completion
  completeClass: string;
  completeClassConfirm: string;
  classCompleted: string;
  classNotStarted: string;
  completionNote: string;
  waitingToLearn: string;
  waitingToTeach: string;
  completionNotePlaceholder: string;
  classCompletionHistory: string;
  noCompletions: string;
  confirmedBy: string;
  completedAt: string;
  sessionNumber: string;
  classCompletionReports: string;
  classCompletionReportsDesc: string;
  
  // Manual System
  manualSystem: string;
  sessionManagement: string;
  sessionManagementDesc: string;
  manualCheckin: string;
  manualCheckinDesc: string;
  scheduleManagement: string;
  scheduleManagementDesc: string;
  teacherStudentRelation: string;
  teacherStudentRelationDesc: string;
  leaveReports: string;
  leaveReportsDesc: string;
  summaryReports: string;
  exportBackup: string;
  exportBackupDesc: string;
  addSessions: string;
  deductSessions: string;
  currentSessions: string;
  amount: string;
  note: string;
  enterReason: string;
  addCheckin: string;
  totalSessions: string;
  teacherPerformance: string;
  teacherClassCount: string;
  teacherClassCountDesc: string;
  studentClassCompletions: string;
  studentClassCompletionsDesc: string;
  noStudentCompletions: string;
  myClassHistory: string;
  noClassHistory: string;
  classesToday: string;
  classesThisWeek: string;
  classesThisMonth: string;
  totalClassesTaught: string;
  studentsToday: string;
  studentsThisWeek: string;
  exportStudents: string;
  exportTeachers: string;
  exportAttendance: string;
  exportLeaves: string;
  exportSummary: string;
  
  // Attendance Log Deletion
  deleteLog: string;
  deleteSelectedLogs: string;
  deleteByDateRange: string;
  deleteLogConfirm: string;
  deleteBulkConfirm: string;
  logsDeleted: string;
  noLogsToDelete: string;
  startDate: string;
  endDate: string;
  deleteAll: string;
  
  // Schedule Types
  weekly: string;
  specificDate: string;
  oneTimeClass: string;
  scheduleType: string;
  
  // Send Message
  sendMessage: string;
  messageHistory: string;
  selectRecipient: string;
  selectRecipientDesc: string;
  searchRecipient: string;
  composeMessage: string;
  message: string;
  messagePlaceholder: string;
  sending: string;
  messageSent: string;
  messageHistoryDesc: string;
  noMessages: string;
  read: string;
  
  // Teacher Availability
  teacherAvailability: string;
  teacherAvailabilityMenu: string;
  teacherAvailabilityDesc: string;
  availableSlots: string;
  addAvailableSlot: string;
  editAvailableSlot: string;
  deleteAvailableSlot: string;
  noAvailableSlots: string;
  availableFrom: string;
  availableTo: string;
  slotType: string;
  weeklySlot: string;
  specificDateSlot: string;
  selectSlotType: string;
  slotNote: string;
  slotNotePlaceholder: string;
  slotAddedSuccessfully: string;
  slotUpdatedSuccessfully: string;
  slotDeletedSuccessfully: string;
  deleteSlotConfirm: string;
  freeTimeSlots: string;
  
  // Contact Admin / Admin Inbox
  contactAdmin: string;
  adminInbox: string;
  sendMessageToAdmin: string;
  subject: string;
  optional: string;
  messages: string;
  send: string;
  confirmDelete: string;
  deleting: string;
  
  // Financial Calculation
  financialCalculation: string;
  financialCalculationDesc: string;
  enterAccessCode: string;
  accessCode: string;
  accessCodePlaceholder: string;
  invalidAccessCode: string;
  unlock: string;
  teacherSection: string;
  adminSection: string;
  ratePerClass: string;
  totalEarnings: string;
  baht: string;
  addAdmin: string;
  editRate: string;
  deleteParty: string;
  deletePartyConfirm: string;
  partyAddedSuccessfully: string;
  partyUpdatedSuccessfully: string;
  partyDeletedSuccessfully: string;
  noFinancialData: string;
  grandTotal: string;
  addManualEntry: string;
  manualClassCount: string;
  periodType: string;
  daily: string;
  monthly: string;
  periodDate: string;
  classesCount: string;
  entryAddedSuccessfully: string;
  enterName: string;
  enterRate: string;
  enterAmount: string;
  clickToEdit: string;
  addAmount: string;
  incomeRate: string;
  selectPeriod: string;
  periodDaily: string;
  periodWeekly: string;
  periodMonthly: string;
  selectDate: string;
  adminEarningsTotal: string;
}

const translations: Record<Language, Translations> = {
  th: {
    // Navigation
    dashboard: "หน้าหลัก",
    userManagement: "จัดการผู้ใช้",
    schedule: "ตารางเรียน",
    leaveRequest: "ลางาน/ลาเรียน",
    attendanceLogs: "ประวัติเข้าใช้",
    settings: "ตั้งค่า",
    logout: "ออกจากระบบ",
    menu: "เมนู",
    
    // Roles
    admin: "ผู้ดูแลระบบ",
    student: "นักเรียน",
    teacher: "ครู",
    
    // Common
    save: "บันทึก",
    saving: "กำลังบันทึก...",
    cancel: "ยกเลิก",
    add: "เพิ่ม",
    edit: "แก้ไข",
    delete: "ลบ",
    actions: "จัดการ",
    search: "ค้นหา",
    loading: "กำลังโหลด...",
    noData: "ไม่มีข้อมูล",
    confirm: "ยืนยัน",
    close: "ปิด",
    submit: "ส่ง",
    submitting: "กำลังส่ง...",
    person: "คน",
    people: "คนทั้งหมด",
    items: "รายการ",
    total: "ทั้งหมด",
    all: "ทั้งหมด",
    clearFilter: "ล้างตัวกรอง",
    showing: "แสดง",
    preview: "ตัวอย่าง",
    notSpecified: "ไม่ระบุ",
    none: "ไม่มี",
    
    // Dashboard - Admin
    adminDashboard: "Admin Dashboard",
    totalStudents: "นักเรียนทั้งหมด",
    totalTeachers: "ครูทั้งหมด",
    pendingLeaves: "ใบลารออนุมัติ",
    todayLogins: "เข้าระบบวันนี้",
    recentLogins: "ประวัติเข้าระบบล่าสุด",
    noLoginHistory: "ยังไม่มีประวัติ",
    
    // Dashboard - Student
    myInfo: "ข้อมูลของฉัน",
    myProgress: "ความก้าวหน้า",
    classSession: "คาบเรียน",
    remainingSessions: "เหลือ",
    noStudentData: "ยังไม่มีข้อมูลนักเรียน",
    contactAdminToRegister: "กรุณาติดต่อ Admin เพื่อลงทะเบียน",
    classStartingSoon: "คลาสกำลังจะเริ่มใน 15 นาที!",
    attendanceRecorded: "บันทึกการเข้าเรียนเรียบร้อย",
    alreadyRecordedToday: "บันทึกการเข้าเรียนวันนี้แล้ว",
    outsideClassWindow: "ยังไม่ถึงเวลาเรียน หรือเลยเวลาเรียนแล้ว",
    allClassesCompleted: "เรียนครบทุกคาบแล้ว",
    sessionRecorded: "คาบที่",
    assignedTeacher: "ครูผู้สอน",
    locatedAt: "อยู่ที่",
    age: "อายุ",
    years: "ปี",
    studyEvery: "เรียนทุกวัน",
    atTime: "น.",
    enterClassroom: "เข้าห้องเรียน",
    classroomLink: "ลิงก์ห้องเรียน",
    clickLinkToEnter: "คลิกที่ลิงก์เพื่อเข้าห้องเรียน",
    noClassroomLink: "ยังไม่มีลิงก์ห้องเรียน",
    contactLine: "ติดต่อ Line",
    requestLeave: "แจ้งลาเรียน",
    noteFromAdmin: "หมายเหตุจาก Admin",
    paymentQrCode: "ช่องทางชำระเงิน",
    
    // Dashboard - Teacher
    noTeacherData: "ยังไม่มีข้อมูลครู",
    studentsTeaching: "นักเรียนที่สอน",
    noStudentsAssigned: "ยังไม่มีนักเรียนที่ถูกมอบหมาย",
    enterTeachingRoom: "เข้าห้องสอน",
    myMeetLink: "ลิงก์ Google Meet ของฉัน",
    myMeetLinkDescription: "ตั้งค่าลิงก์ Google Meet สำหรับห้องเรียนของคุณ",
    noMeetLinkSet: "ยังไม่ได้ตั้งค่าลิงก์ Google Meet",
    requestTeachingLeave: "แจ้งลาสอน",
    session: "คาบ",
    remaining: "เหลือ",
    
    // User Management
    students: "นักเรียน",
    teachers: "ครู",
    addStudent: "เพิ่มนักเรียน",
    addTeacher: "เพิ่มครู",
    editStudent: "แก้ไขนักเรียน",
    editTeacher: "แก้ไขครู",
    fullName: "ชื่อ-นามสกุล",
    nickname: "ชื่อเล่น",
    location: "อยู่ที่ไหน",
    selectTeacher: "เลือกครู",
    googleMeetLink: "Google Meet Link",
    deleteConfirm: "ยืนยันการลบ",
    deleteConfirmStudent: "ต้องการลบนักเรียนคนนี้?",
    deleteConfirmTeacher: "ต้องการลบครูคนนี้?",
    noStudents: "ยังไม่มีนักเรียน",
    noTeachers: "ยังไม่มีครู",
    
    // Schedule
    scheduleTitle: "ตารางเรียน",
    teachingSchedule: "ตารางสอน",
    studySchedule: "ตารางเรียน",
    manageSchedule: "จัดตารางเรียน",
    mySchedule: "ตารางของฉัน",
    scheduleDay: "วันเรียน",
    scheduleTime: "เวลาเรียน",
    selectDay: "เลือกวัน",
    totalClasses: "จำนวนคาบทั้งหมด",
    completedClasses: "คาบที่เรียนแล้ว",
    noScheduleSet: "ยังไม่กำหนดตาราง",
    sessionOf: "จากทั้งหมด",
    currentClass: "คาบที่",
    studyDays: "วันเรียน",
    clickToAdd: "กดเพิ่มเพื่อกำหนดวันเรียน",
    teacherScheduleMenu: "ตารางสอนครู",
    studentScheduleMenu: "ตารางเรียน",
    classReportsMenu: "รายงานการเรียน",
    editSlot: "แก้ไข",
    editScheduleSlot: "แก้ไขตารางสอน",
    slotDetails: "รายละเอียด",
    studentsInSlot: "นักเรียนในช่วงเวลานี้",
    removeFromSlot: "นำออก",
    addToSlot: "เพิ่มนักเรียน",
    changeDay: "เปลี่ยนวัน",
    changeTime: "เปลี่ยนเวลา",
    changeTeacher: "เปลี่ยนครู",
    noChanges: "ไม่มีการเปลี่ยนแปลง",
    confirmChanges: "ยืนยันการเปลี่ยนแปลง",
    
    // Days of week
    monday: "จันทร์",
    tuesday: "อังคาร",
    wednesday: "พุธ",
    thursday: "พฤหัสบดี",
    friday: "ศุกร์",
    saturday: "เสาร์",
    sunday: "อาทิตย์",
    
    // Leave Request
    leaveManagement: "จัดการใบลา",
    submitLeave: "ส่งใบลา",
    newLeave: "ส่งใบลา",
    leaveDate: "วันที่ลา",
    classDate: "วันที่เรียน",
    dateToLeave: "วันที่ต้องการลา",
    reason: "เหตุผล",
    reasonPlaceholder: "ระบุเหตุผลในการลา...",
    status: "สถานะ",
    pending: "รอดำเนินการ",
    approved: "อนุมัติแล้ว",
    rejected: "ปฏิเสธ",
    approve: "อนุมัติ",
    reject: "ปฏิเสธ",
    noLeaveRequests: "ยังไม่มีใบลา",
    noResults: "ไม่พบผลลัพธ์",
    leaveSubmitted: "ส่งใบลาสำเร็จ",
    submittedOn: "ส่งเมื่อ",
    requestStudentLeave: "แจ้งลาเรียน",
    reviewNote: "หมายเหตุ",
    reviewNotePlaceholder: "หมายเหตุถึงผู้ขอลา (ถ้ามี)...",
    addReviewNote: "เพิ่มหมายเหตุ",
    confirmApprove: "ยืนยันการอนุมัติ",
    confirmReject: "ยืนยันการปฏิเสธ",
    adminReviewNote: "หมายเหตุจากแอดมิน",
    requestTeacherLeave: "แจ้งลาสอน",
    leaveRequestOn: "ลาวันที่",
    leaveNotifications: "แจ้งเตือนการลา",
    noNewNotifications: "ไม่มีแจ้งเตือนใหม่",
    markAsRead: "อ่านแล้ว",
    markAllAsRead: "อ่านทั้งหมด",
    teacherOnLeave: "ครูลา",
    studentOnLeave: "นักเรียนลา",
    deleteConfirmLeave: "ต้องการลบใบลานี้?",
    deleteConfirmCompletion: "ต้องการลบบันทึกการเรียนนี้?",
    deleteConfirmCheckin: "ต้องการลบบันทึกเช็คอินนี้?",
    
    // Attendance
    loginHistory: "ประวัติเข้าระบบ",
    filterByDate: "กรองตามวันที่",
    
    // Settings
    systemSettings: "ตั้งค่าระบบ",
    lineIdLabel: "Line ID",
    lineIdDescription: "Line ID สำหรับติดต่อ Admin",
    qrCodeLabel: "QR Code โอนเงิน",
    qrCodeDescription: "URL รูปภาพ QR Code สำหรับโอนเงิน",
    meetLinkLabel: "Google Meet Link",
    meetLinkDescription: "ลิ้งก์ Google Meet หลัก (ใช้เมื่อไม่ได้กำหนดให้นักเรียน/ครูแต่ละคน)",
    adminNoteLabel: "หมายเหตุ / ประกาศ",
    adminNoteDescription: "ข้อความที่จะแสดงให้นักเรียนและครูเห็น",
    adminNotePlaceholder: "เขียนข้อความประกาศหรือหมายเหตุที่นี่...",
    balloonMessageLabel: "ข้อความบอลลูน",
    balloonMessageDescription: "ข้อความนี้จะแสดงเป็นการแจ้งเตือนแบบ popup เมื่อนักเรียน/ครูเข้าสู่ระบบ",
    balloonMessagePlaceholder: "พิมพ์ข้อความที่ต้องการแจ้งเตือน...",
    
    // Auth
    login: "เข้าสู่ระบบ",
    loggingIn: "กำลังเข้าสู่ระบบ...",
    register: "ลงทะเบียน",
    registering: "กำลังลงทะเบียน...",
    email: "อีเมล",
    password: "รหัสผ่าน",
    confirmPassword: "ยืนยันรหัสผ่าน",
    alreadyHaveAccount: "มีบัญชีแล้ว? เข้าสู่ระบบ",
    dontHaveAccount: "ยังไม่มีบัญชี? ลงทะเบียน",
    loginDescription: "เข้าสู่ระบบเพื่อจัดการคลาสเรียนและติดตามความก้าวหน้า",
    registerDescription: "สร้างบัญชีใหม่สำหรับนักเรียนหรือครู",
    userType: "ประเภทผู้ใช้",
    selectType: "เลือกประเภท",
    teachingLocation: "สถานที่สอน",
    teachingLocationPlaceholder: "เช่น กรุงเทพ, Online",
    waitingApproval: "ลงทะเบียนสำเร็จ รอ Admin อนุมัติ",
    adminLogin: "สำหรับ Admin",
    studentTeacherLogin: "นักเรียน / ครู",
    enterCode: "กรอกรหัสของคุณ",
    codePlaceholder: "เช่น S260001 หรือ T260001",
    codeNotFound: "ไม่พบรหัสนี้ในระบบ",
    accountNotActive: "บัญชีนี้ถูกระงับการใช้งาน",
    
    // Errors & Messages
    error: "เกิดข้อผิดพลาด",
    success: "สำเร็จ",
    pleaseEnterName: "กรุณากรอกชื่อ-นามสกุล",
    pleaseFillAllFields: "กรุณากรอกข้อมูลให้ครบ",
    passwordMismatch: "รหัสผ่านไม่ตรงกัน",
    passwordMinLength: "รหัสผ่านต้องมีอย่างน้อย 6 ตัวอักษร",
    pleaseEnterLocation: "กรุณากรอกสถานที่สอน",
    addedSuccessfully: "เพิ่มสำเร็จ",
    updatedSuccessfully: "อัพเดทสำเร็จ",
    deletedSuccessfully: "ลบสำเร็จ",
    savedSuccessfully: "บันทึกสำเร็จ",
    loginSuccess: "เข้าสู่ระบบสำเร็จ",
    loginFailed: "เข้าสู่ระบบไม่สำเร็จ",
    registerSuccess: "ลงทะเบียนสำเร็จ",
    registerFailed: "ลงทะเบียนไม่สำเร็จ",
    invalidCredentials: "อีเมลหรือรหัสผ่านไม่ถูกต้อง",
    invalidEmail: "รูปแบบอีเมลไม่ถูกต้อง",
    tooManyAttempts: "ลองเข้าสู่ระบบหลายครั้งเกินไป กรุณารอสักครู่",
    emailInUse: "อีเมลนี้ถูกใช้งานแล้ว",
    weakPassword: "รหัสผ่านไม่ปลอดภัยเพียงพอ",
    
    emailPlaceholder: "ตัวอย่าง@email.com",
    meetLinkPlaceholder: "https://meet.google.com/xxx-xxxx-xxx",
    qrCodePlaceholder: "https://example.com/qrcode.png",
    lineIdPlaceholder: "@7jenglish",
    qrCodeAlt: "QR Code สำหรับชำระเงิน",
    
    // File Upload
    uploadImage: "อัปโหลดรูป",
    chooseFile: "เลือกไฟล์",
    removeImage: "ลบรูป",
    orEnterUrl: "หรือใส่ลิงก์รูป",
    imageTooLarge: "ไฟล์ใหญ่เกินไป (สูงสุด 500KB)",
    invalidImageFormat: "รองรับเฉพาะไฟล์รูปภาพ (JPG, PNG, GIF)",
    profileImage: "รูปโปรไฟล์",
    uploadPhoto: "อัปโหลดรูป",
    remove: "ลบ",
    
    // Class Completion
    completeClass: "เรียนเสร็จ",
    completeClassConfirm: "ยืนยันว่านักเรียนเรียนเสร็จแล้ว ช่วงเวลานี้จะถูกลบออกจากตาราง",
    classCompleted: "บันทึกเสร็จสิ้น",
    classNotStarted: "ยังไม่ถึงเวลาเรียน กรุณารอจนถึงเวลาที่กำหนด",
    completionNote: "หมายเหตุ",
    waitingToLearn: "รอเรียน",
    waitingToTeach: "รอสอน",
    completionNotePlaceholder: "บันทึกเพิ่มเติม (ไม่บังคับ)",
    classCompletionHistory: "ประวัติการเรียนเสร็จ",
    noCompletions: "ยังไม่มีข้อมูลการเรียนเสร็จ",
    confirmedBy: "ยืนยันโดย",
    completedAt: "เวลา",
    sessionNumber: "ครั้งที่",
    classCompletionReports: "รายงานยืนยันคลาส",
    classCompletionReportsDesc: "ดูประวัติการยืนยันการเรียนการสอนทั้งหมด",

    // Manual System
    manualSystem: "ระบบจัดการแบบ Manual",
    sessionManagement: "จัดการคาบเรียน",
    sessionManagementDesc: "ดูและปรับจำนวนคาบเรียนของนักเรียน",
    manualCheckin: "บันทึกเช็คอิน",
    manualCheckinDesc: "บันทึกการเข้าเรียน/สอนด้วยมือ",
    scheduleManagement: "จัดการตารางเรียน",
    scheduleManagementDesc: "ดูและแก้ไขตารางเรียนทั้งหมด",
    teacherStudentRelation: "ความสัมพันธ์ครู-นักเรียน",
    teacherStudentRelationDesc: "ดูว่าครูคนใดสอนนักเรียนคนใด",
    leaveReports: "รายงานการลา",
    leaveReportsDesc: "ตรวจสอบและจัดการใบลาทั้งหมด",
    summaryReports: "สรุปรายงาน",
    exportBackup: "Export / Backup",
    exportBackupDesc: "ส่งออกข้อมูลเป็นไฟล์ PDF",
    addSessions: "เพิ่มคาบเรียน",
    deductSessions: "หักคาบเรียน",
    currentSessions: "คาบปัจจุบัน",
    amount: "จำนวน",
    note: "บันทึก",
    enterReason: "กรอกเหตุผล...",
    addCheckin: "เพิ่มบันทึก",
    totalSessions: "คาบเรียนทั้งหมด",
    teacherPerformance: "ผลงานครู",
    teacherClassCount: "นับคาบสอนครู",
    teacherClassCountDesc: "ดูจำนวนคาบที่ครูแต่ละคนสอน",
    studentClassCompletions: "รายงานการเรียนนักเรียน",
    studentClassCompletionsDesc: "ดูประวัติการเรียนของนักเรียนแต่ละคน",
    noStudentCompletions: "ยังไม่มีข้อมูลการเรียน",
    myClassHistory: "ประวัติการเรียนของฉัน",
    noClassHistory: "ยังไม่มีประวัติการเรียน",
    classesToday: "วันนี้",
    classesThisWeek: "สัปดาห์นี้",
    classesThisMonth: "เดือนนี้",
    totalClassesTaught: "รวมทั้งหมด",
    studentsToday: "นักเรียน (วันนี้)",
    studentsThisWeek: "นักเรียน (สัปดาห์)",
    exportStudents: "Export นักเรียน",
    exportTeachers: "Export ครู",
    exportAttendance: "Export การเข้าเรียน",
    exportLeaves: "Export ใบลา",
    exportSummary: "Export สรุป",
    
    // Attendance Log Deletion
    deleteLog: "ลบรายการ",
    deleteSelectedLogs: "ลบรายการที่เลือก",
    deleteByDateRange: "ลบตามช่วงวันที่",
    deleteLogConfirm: "ต้องการลบรายการนี้หรือไม่?",
    deleteBulkConfirm: "ต้องการลบประวัติการเข้าใช้งานในช่วงวันที่เลือกหรือไม่? การลบนี้ไม่สามารถกู้คืนได้",
    logsDeleted: "ลบประวัติเรียบร้อยแล้ว",
    noLogsToDelete: "ไม่พบรายการที่จะลบในช่วงวันที่เลือก",
    startDate: "วันที่เริ่มต้น",
    endDate: "วันที่สิ้นสุด",
    deleteAll: "ลบทั้งหมด",
    
    // Schedule Types
    weekly: "รายสัปดาห์",
    specificDate: "วันที่เฉพาะ",
    oneTimeClass: "คลาสครั้งเดียว",
    scheduleType: "ประเภทตาราง",
    
    // Send Message
    sendMessage: "ส่งข้อความ",
    messageHistory: "ประวัติข้อความ",
    selectRecipient: "เลือกผู้รับ",
    selectRecipientDesc: "เลือกนักเรียนหรือครูที่ต้องการส่งข้อความ",
    searchRecipient: "ค้นหาชื่อหรือรหัส...",
    composeMessage: "เขียนข้อความ",
    message: "ข้อความ",
    messagePlaceholder: "พิมพ์ข้อความที่ต้องการส่ง...",
    sending: "กำลังส่ง...",
    messageSent: "ส่งข้อความสำเร็จ",
    messageHistoryDesc: "ดูข้อความที่ส่งไปแล้วทั้งหมด",
    noMessages: "ยังไม่มีข้อความ",
    read: "อ่านแล้ว",
    
    // Teacher Availability
    teacherAvailability: "ช่วงเวลาว่างของครู",
    teacherAvailabilityMenu: "เวลาว่างครู",
    teacherAvailabilityDesc: "จัดการช่วงเวลาที่ครูพร้อมสอน",
    availableSlots: "ช่วงเวลาว่าง",
    addAvailableSlot: "เพิ่มช่วงเวลาว่าง",
    editAvailableSlot: "แก้ไขช่วงเวลาว่าง",
    deleteAvailableSlot: "ลบช่วงเวลาว่าง",
    noAvailableSlots: "ยังไม่มีช่วงเวลาว่าง",
    availableFrom: "เริ่ม",
    availableTo: "ถึง",
    slotType: "ประเภท",
    weeklySlot: "รายสัปดาห์",
    specificDateSlot: "วันเฉพาะ",
    selectSlotType: "เลือกประเภท",
    slotNote: "หมายเหตุ",
    slotNotePlaceholder: "หมายเหตุ (ถ้ามี)...",
    slotAddedSuccessfully: "เพิ่มช่วงเวลาว่างสำเร็จ",
    slotUpdatedSuccessfully: "อัปเดตช่วงเวลาว่างสำเร็จ",
    slotDeletedSuccessfully: "ลบช่วงเวลาว่างสำเร็จ",
    deleteSlotConfirm: "ต้องการลบช่วงเวลานี้?",
    freeTimeSlots: "ช่วงเวลาว่าง",
    
    // Contact Admin / Admin Inbox
    contactAdmin: "ติดต่อผู้ดูแลระบบ",
    adminInbox: "กล่องข้อความ",
    sendMessageToAdmin: "ส่งข้อความถึงผู้ดูแลระบบ",
    subject: "หัวข้อ",
    optional: "ไม่บังคับ",
    messages: "ข้อความ",
    send: "ส่ง",
    confirmDelete: "ยืนยันการลบ",
    deleting: "กำลังลบ...",
    
    // Financial Calculation
    financialCalculation: "คำนวณการเงิน",
    financialCalculationDesc: "คำนวณรายได้ครูและผู้ดูแลระบบ",
    enterAccessCode: "กรุณาใส่รหัสเข้าถึง",
    accessCode: "รหัสเข้าถึง",
    accessCodePlaceholder: "ใส่รหัส...",
    invalidAccessCode: "รหัสไม่ถูกต้อง",
    unlock: "ปลดล็อก",
    teacherSection: "ครู",
    adminSection: "ผู้ดูแลระบบ",
    ratePerClass: "อัตรา/คาบ",
    totalEarnings: "รายได้รวม",
    baht: "บาท",
    addAdmin: "เพิ่มผู้ดูแลระบบ",
    editRate: "แก้ไขอัตรา",
    deleteParty: "ลบรายการ",
    deletePartyConfirm: "คุณต้องการลบรายการนี้หรือไม่?",
    partyAddedSuccessfully: "เพิ่มรายการสำเร็จ",
    partyUpdatedSuccessfully: "อัปเดตสำเร็จ",
    partyDeletedSuccessfully: "ลบรายการสำเร็จ",
    noFinancialData: "ไม่มีข้อมูลการเงิน",
    grandTotal: "ยอดรวมทั้งหมด",
    addManualEntry: "เพิ่มจำนวนคาบ",
    manualClassCount: "จำนวนคาบ",
    periodType: "ประเภท",
    daily: "รายวัน",
    monthly: "รายเดือน",
    periodDate: "วันที่",
    classesCount: "จำนวนคาบ",
    entryAddedSuccessfully: "เพิ่มข้อมูลสำเร็จ",
    enterName: "ใส่ชื่อ",
    enterRate: "ใส่อัตราเงิน",
    enterAmount: "ใส่จำนวนเงิน",
    clickToEdit: "คลิกเพื่อเพิ่ม",
    addAmount: "เพิ่มรายได้",
    incomeRate: "อัตรารายได้",
    selectPeriod: "เลือกช่วงเวลา",
    periodDaily: "รายวัน",
    periodWeekly: "รายสัปดาห์",
    periodMonthly: "รายเดือน",
    selectDate: "เลือกวันที่",
    adminEarningsTotal: "รวมรายได้ผู้ดูแลระบบ",
  },
  en: {
    // Navigation
    dashboard: "Dashboard",
    userManagement: "User Management",
    schedule: "Schedule",
    leaveRequest: "Leave Request",
    attendanceLogs: "Attendance Logs",
    settings: "Settings",
    logout: "Logout",
    menu: "Menu",
    
    // Roles
    admin: "Admin",
    student: "Student",
    teacher: "Teacher",
    
    // Common
    save: "Save",
    saving: "Saving...",
    cancel: "Cancel",
    add: "Add",
    edit: "Edit",
    delete: "Delete",
    actions: "Actions",
    search: "Search",
    loading: "Loading...",
    noData: "No data",
    confirm: "Confirm",
    close: "Close",
    submit: "Submit",
    submitting: "Submitting...",
    person: "person",
    people: "total",
    items: "items",
    total: "Total",
    all: "All",
    clearFilter: "Clear filter",
    showing: "Showing",
    preview: "Preview",
    notSpecified: "Not specified",
    none: "None",
    
    // Dashboard - Admin
    adminDashboard: "Admin Dashboard",
    totalStudents: "Total Students",
    totalTeachers: "Total Teachers",
    pendingLeaves: "Pending Leaves",
    todayLogins: "Today Logins",
    recentLogins: "Recent Login History",
    noLoginHistory: "No history yet",
    
    // Dashboard - Student
    myInfo: "My Information",
    myProgress: "Progress",
    classSession: "Sessions",
    remainingSessions: "remaining",
    noStudentData: "No student data yet",
    contactAdminToRegister: "Please contact Admin to register",
    classStartingSoon: "Class starting in 15 minutes!",
    attendanceRecorded: "Attendance recorded successfully",
    alreadyRecordedToday: "Attendance already recorded today",
    outsideClassWindow: "Outside class time window",
    allClassesCompleted: "All classes completed",
    sessionRecorded: "Session",
    assignedTeacher: "Teacher",
    locatedAt: "Located at",
    age: "Age",
    years: "years",
    studyEvery: "Study every",
    atTime: "",
    enterClassroom: "Enter Classroom",
    classroomLink: "Classroom Link",
    clickLinkToEnter: "Click the link to enter classroom",
    noClassroomLink: "No classroom link available",
    contactLine: "Contact Line",
    requestLeave: "Request Leave",
    noteFromAdmin: "Note from Admin",
    paymentQrCode: "Payment",
    
    // Dashboard - Teacher
    noTeacherData: "No teacher data yet",
    studentsTeaching: "Students Teaching",
    noStudentsAssigned: "No students assigned yet",
    enterTeachingRoom: "Enter Teaching Room",
    myMeetLink: "My Google Meet Link",
    myMeetLinkDescription: "Set your Google Meet link for your classroom",
    noMeetLinkSet: "Google Meet link not set",
    requestTeachingLeave: "Request Leave",
    session: "Session",
    remaining: "remaining",
    
    // User Management
    students: "Students",
    teachers: "Teachers",
    addStudent: "Add Student",
    addTeacher: "Add Teacher",
    editStudent: "Edit Student",
    editTeacher: "Edit Teacher",
    fullName: "Full Name",
    nickname: "Nickname",
    location: "Location",
    selectTeacher: "Select Teacher",
    googleMeetLink: "Google Meet Link",
    deleteConfirm: "Confirm Delete",
    deleteConfirmStudent: "Delete this student?",
    deleteConfirmTeacher: "Delete this teacher?",
    noStudents: "No students yet",
    noTeachers: "No teachers yet",
    
    // Schedule
    scheduleTitle: "Schedule",
    teachingSchedule: "Teaching Schedule",
    studySchedule: "Study Schedule",
    manageSchedule: "Manage Schedule",
    mySchedule: "My Schedule",
    scheduleDay: "Study Day",
    scheduleTime: "Study Time",
    selectDay: "Select day",
    totalClasses: "Total Sessions",
    completedClasses: "Completed Sessions",
    noScheduleSet: "No schedule set",
    sessionOf: "of",
    currentClass: "Class",
    studyDays: "Study Days",
    clickToAdd: "Click Add to set study days",
    teacherScheduleMenu: "Teacher Schedule",
    studentScheduleMenu: "Student Schedule",
    classReportsMenu: "Class Reports",
    editSlot: "Edit",
    editScheduleSlot: "Edit Schedule Slot",
    slotDetails: "Slot Details",
    studentsInSlot: "Students in this slot",
    removeFromSlot: "Remove",
    addToSlot: "Add Student",
    changeDay: "Change Day",
    changeTime: "Change Time",
    changeTeacher: "Change Teacher",
    noChanges: "No changes",
    confirmChanges: "Confirm Changes",
    
    // Days of week
    monday: "Monday",
    tuesday: "Tuesday",
    wednesday: "Wednesday",
    thursday: "Thursday",
    friday: "Friday",
    saturday: "Saturday",
    sunday: "Sunday",
    
    // Leave Request
    leaveManagement: "Leave Management",
    submitLeave: "Submit Leave",
    newLeave: "New Leave",
    leaveDate: "Leave Date",
    classDate: "Class Date",
    dateToLeave: "Date to Leave",
    reason: "Reason",
    reasonPlaceholder: "Enter reason for leave...",
    status: "Status",
    pending: "Pending",
    approved: "Approved",
    rejected: "Rejected",
    approve: "Approve",
    reject: "Reject",
    noLeaveRequests: "No leave requests",
    noResults: "No results found",
    leaveSubmitted: "Leave submitted successfully",
    submittedOn: "Submitted on",
    requestStudentLeave: "Request Leave",
    reviewNote: "Note",
    reviewNotePlaceholder: "Note to requester (optional)...",
    addReviewNote: "Add Note",
    confirmApprove: "Confirm Approval",
    confirmReject: "Confirm Rejection",
    adminReviewNote: "Note from Admin",
    requestTeacherLeave: "Request Leave",
    leaveRequestOn: "Leave on",
    leaveNotifications: "Leave Notifications",
    noNewNotifications: "No new notifications",
    markAsRead: "Mark as read",
    markAllAsRead: "Mark all as read",
    teacherOnLeave: "Teacher on leave",
    studentOnLeave: "Student on leave",
    deleteConfirmLeave: "Delete this leave request?",
    deleteConfirmCompletion: "Delete this class completion record?",
    deleteConfirmCheckin: "Delete this check-in record?",
    
    // Attendance
    loginHistory: "Login History",
    filterByDate: "Filter by date",
    
    // Settings
    systemSettings: "System Settings",
    lineIdLabel: "Line ID",
    lineIdDescription: "Line ID to contact Admin",
    qrCodeLabel: "Payment QR Code",
    qrCodeDescription: "QR Code image URL for payment",
    meetLinkLabel: "Google Meet Link",
    meetLinkDescription: "Default Google Meet link (used when not assigned to specific student/teacher)",
    adminNoteLabel: "Notes / Announcements",
    adminNoteDescription: "Message displayed to students and teachers",
    adminNotePlaceholder: "Write announcements or notes here...",
    balloonMessageLabel: "Balloon Message",
    balloonMessageDescription: "This message will appear as a popup notification when students/teachers login",
    balloonMessagePlaceholder: "Type notification message...",
    
    // Auth
    login: "Login",
    loggingIn: "Logging in...",
    register: "Register",
    registering: "Registering...",
    email: "Email",
    password: "Password",
    confirmPassword: "Confirm Password",
    alreadyHaveAccount: "Already have an account? Login",
    dontHaveAccount: "Don't have an account? Register",
    loginDescription: "Login to manage classes and track progress",
    registerDescription: "Create a new account for student or teacher",
    userType: "User Type",
    selectType: "Select type",
    teachingLocation: "Teaching Location",
    teachingLocationPlaceholder: "e.g., Bangkok, Online",
    waitingApproval: "Registered successfully. Waiting for Admin approval",
    adminLogin: "Admin Login",
    studentTeacherLogin: "Student / Teacher",
    enterCode: "Enter your code",
    codePlaceholder: "e.g., S260001 or T260001",
    codeNotFound: "Code not found in system",
    accountNotActive: "This account is suspended",
    
    // Errors & Messages
    error: "Error",
    success: "Success",
    pleaseEnterName: "Please enter full name",
    pleaseFillAllFields: "Please fill all fields",
    passwordMismatch: "Passwords do not match",
    passwordMinLength: "Password must be at least 6 characters",
    pleaseEnterLocation: "Please enter teaching location",
    addedSuccessfully: "Added successfully",
    updatedSuccessfully: "Updated successfully",
    deletedSuccessfully: "Deleted successfully",
    savedSuccessfully: "Saved successfully",
    loginSuccess: "Login successful",
    loginFailed: "Login failed",
    registerSuccess: "Registration successful",
    registerFailed: "Registration failed",
    invalidCredentials: "Invalid email or password",
    invalidEmail: "Invalid email format",
    tooManyAttempts: "Too many attempts. Please wait a moment",
    emailInUse: "Email already in use",
    weakPassword: "Password is not strong enough",
    
    emailPlaceholder: "example@email.com",
    meetLinkPlaceholder: "https://meet.google.com/xxx-xxxx-xxx",
    qrCodePlaceholder: "https://example.com/qrcode.png",
    lineIdPlaceholder: "@7jenglish",
    qrCodeAlt: "Payment QR Code",
    
    // File Upload
    uploadImage: "Upload Image",
    chooseFile: "Choose File",
    removeImage: "Remove Image",
    orEnterUrl: "Or enter image URL",
    imageTooLarge: "File too large (max 500KB)",
    invalidImageFormat: "Only image files supported (JPG, PNG, GIF)",
    profileImage: "Profile Image",
    uploadPhoto: "Upload Photo",
    remove: "Remove",
    
    // Class Completion
    completeClass: "Complete Class",
    completeClassConfirm: "Confirm that student has completed this class. This time slot will be removed from schedule.",
    classCompleted: "Class completed",
    classNotStarted: "Class has not started yet. Please wait until the scheduled time.",
    completionNote: "Note",
    waitingToLearn: "Waiting",
    waitingToTeach: "Waiting",
    completionNotePlaceholder: "Additional notes (optional)",
    classCompletionHistory: "Class Completion History",
    noCompletions: "No completion records yet",
    confirmedBy: "Confirmed by",
    completedAt: "Time",
    sessionNumber: "Session",
    classCompletionReports: "Class Completion Reports",
    classCompletionReportsDesc: "View all teaching confirmation records",

    // Manual System
    manualSystem: "Manual System",
    sessionManagement: "Session Management",
    sessionManagementDesc: "View and adjust student class sessions",
    manualCheckin: "Manual Check-in",
    manualCheckinDesc: "Record attendance manually",
    scheduleManagement: "Schedule Management",
    scheduleManagementDesc: "View and edit all schedules",
    teacherStudentRelation: "Teacher-Student Relations",
    teacherStudentRelationDesc: "View which teacher teaches which student",
    leaveReports: "Leave Reports",
    leaveReportsDesc: "Review and manage all leave requests",
    summaryReports: "Summary Reports",
    exportBackup: "Export / Backup",
    exportBackupDesc: "Export data to PDF files",
    addSessions: "Add Sessions",
    deductSessions: "Deduct Sessions",
    currentSessions: "Current Sessions",
    amount: "Amount",
    note: "Note",
    enterReason: "Enter reason...",
    addCheckin: "Add Record",
    totalSessions: "Total Sessions",
    teacherPerformance: "Teacher Performance",
    teacherClassCount: "Teacher Class Count",
    teacherClassCountDesc: "View class count for each teacher",
    studentClassCompletions: "Student Class Reports",
    studentClassCompletionsDesc: "View class completion history for each student",
    noStudentCompletions: "No class completion data",
    myClassHistory: "My Class History",
    noClassHistory: "No class history yet",
    classesToday: "Today",
    classesThisWeek: "This Week",
    classesThisMonth: "This Month",
    totalClassesTaught: "Total",
    studentsToday: "Students (Today)",
    studentsThisWeek: "Students (Week)",
    exportStudents: "Export Students",
    exportTeachers: "Export Teachers",
    exportAttendance: "Export Attendance",
    exportLeaves: "Export Leaves",
    exportSummary: "Export Summary",
    
    // Attendance Log Deletion
    deleteLog: "Delete",
    deleteSelectedLogs: "Delete Selected",
    deleteByDateRange: "Delete by Date Range",
    deleteLogConfirm: "Are you sure you want to delete this log?",
    deleteBulkConfirm: "Are you sure you want to delete login history in the selected date range? This action cannot be undone.",
    logsDeleted: "Logs deleted successfully",
    noLogsToDelete: "No logs found in the selected date range",
    startDate: "Start Date",
    endDate: "End Date",
    deleteAll: "Delete All",
    
    // Schedule Types
    weekly: "Weekly",
    specificDate: "Specific Date",
    oneTimeClass: "One-time Class",
    scheduleType: "Schedule Type",
    
    // Send Message
    sendMessage: "Send Message",
    messageHistory: "Message History",
    selectRecipient: "Select Recipient",
    selectRecipientDesc: "Choose a student or teacher to send a message",
    searchRecipient: "Search name or code...",
    composeMessage: "Compose Message",
    message: "Message",
    messagePlaceholder: "Type your message here...",
    sending: "Sending...",
    messageSent: "Message sent successfully",
    messageHistoryDesc: "View all sent messages",
    noMessages: "No messages yet",
    read: "Read",
    
    // Teacher Availability
    teacherAvailability: "Teacher Availability",
    teacherAvailabilityMenu: "Teacher Availability",
    teacherAvailabilityDesc: "Manage teacher available time slots",
    availableSlots: "Available Slots",
    addAvailableSlot: "Add Available Slot",
    editAvailableSlot: "Edit Available Slot",
    deleteAvailableSlot: "Delete Available Slot",
    noAvailableSlots: "No available slots",
    availableFrom: "From",
    availableTo: "To",
    slotType: "Type",
    weeklySlot: "Weekly",
    specificDateSlot: "Specific Date",
    selectSlotType: "Select type",
    slotNote: "Note",
    slotNotePlaceholder: "Note (optional)...",
    slotAddedSuccessfully: "Slot added successfully",
    slotUpdatedSuccessfully: "Slot updated successfully",
    slotDeletedSuccessfully: "Slot deleted successfully",
    deleteSlotConfirm: "Delete this slot?",
    freeTimeSlots: "Free Time Slots",
    
    // Contact Admin / Admin Inbox
    contactAdmin: "Contact Admin",
    adminInbox: "Admin Inbox",
    sendMessageToAdmin: "Send Message to Admin",
    subject: "Subject",
    optional: "optional",
    messages: "Messages",
    send: "Send",
    confirmDelete: "Confirm Delete",
    deleting: "Deleting...",
    
    // Financial Calculation
    financialCalculation: "Financial Calculation",
    financialCalculationDesc: "Calculate earnings for teachers and admins",
    enterAccessCode: "Please enter access code",
    accessCode: "Access Code",
    accessCodePlaceholder: "Enter code...",
    invalidAccessCode: "Invalid access code",
    unlock: "Unlock",
    teacherSection: "Teachers",
    adminSection: "Administrators",
    ratePerClass: "Rate/Class",
    totalEarnings: "Total Earnings",
    baht: "Baht",
    addAdmin: "Add Admin",
    editRate: "Edit Rate",
    deleteParty: "Delete",
    deletePartyConfirm: "Are you sure you want to delete this entry?",
    partyAddedSuccessfully: "Entry added successfully",
    partyUpdatedSuccessfully: "Updated successfully",
    partyDeletedSuccessfully: "Entry deleted successfully",
    noFinancialData: "No financial data",
    grandTotal: "Grand Total",
    addManualEntry: "Add Classes",
    manualClassCount: "Class Count",
    periodType: "Type",
    daily: "Daily",
    monthly: "Monthly",
    periodDate: "Date",
    classesCount: "Classes",
    entryAddedSuccessfully: "Entry added successfully",
    enterName: "Enter name",
    enterRate: "Enter rate",
    enterAmount: "Enter amount",
    clickToEdit: "Click to add",
    addAmount: "Add earnings",
    incomeRate: "Income Rate",
    selectPeriod: "Select Period",
    periodDaily: "Daily",
    periodWeekly: "Weekly",
    periodMonthly: "Monthly",
    selectDate: "Select Date",
    adminEarningsTotal: "Admin Earnings Total",
  },
};

interface LanguageContextType {
  language: Language;
  setLanguage: (lang: Language) => void;
  t: Translations;
}

const LanguageContext = createContext<LanguageContextType | undefined>(undefined);

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [language, setLanguage] = useState<Language>(() => {
    const saved = localStorage.getItem("language");
    return (saved as Language) || "th";
  });

  useEffect(() => {
    localStorage.setItem("language", language);
  }, [language]);

  const value = {
    language,
    setLanguage,
    t: translations[language],
  };

  return (
    <LanguageContext.Provider value={value}>
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage() {
  const context = useContext(LanguageContext);
  if (context === undefined) {
    throw new Error("useLanguage must be used within a LanguageProvider");
  }
  return context;
}
