# Deploy Guide — 7JEC V3.0.3

## Stack
- Frontend: React + Vite
- Backend: Firebase (Firestore + Auth)
- Domain: 7jenglish.com (Namecheap)
- Hosting: Firebase Hosting

## เมื่อพร้อม deploy ทำตามขั้นตอนนี้

### 1. Install Firebase CLI (ครั้งแรกครั้งเดียว)
```bash
npm install -g firebase-tools
firebase login
```

### 2. Build app
```bash
cd c:\7JEC_V303
npm install
npm run build
```

### 3. Deploy to Firebase Hosting
```bash
firebase deploy --only hosting
```

### 4. เชื่อม 7jenglish.com กับ Firebase Hosting
1. เปิด Firebase Console → Hosting → Add custom domain
2. กรอก `7jenglish.com`
3. Firebase จะให้ DNS records (A records 2 ตัว)
4. ไปที่ Namecheap → Domain List → 7jenglish.com → Manage DNS
5. เพิ่ม A records ที่ Firebase ให้มา
6. รอ 24-48 ชั่วโมง (DNS propagation)
7. SSL certificate จะ auto-provision

## Firebase Project
- Project ID: studio-2421867306-3d364
- Firestore: ข้อมูลนักเรียน/ครู/ตารางเรียน

## ไฟล์ที่ต้องสร้างก่อน deploy
- `client/.env.local` — Firebase keys (ไม่ commit ใน git)

```
VITE_FIREBASE_API_KEY=...
VITE_FIREBASE_PROJECT_ID=studio-2421867306-3d364
VITE_FIREBASE_APP_ID=...
```
