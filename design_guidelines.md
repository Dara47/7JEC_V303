# Design Guidelines: 7J English Center

## Design Approach

**System-Based Approach**: Drawing from Material Design and educational platforms like Notion and Google Classroom. This utility-focused application prioritizes clarity, efficiency, and role-based information hierarchy.

## Core Design Principles

1. **Mobile-First Clarity**: Clean, scannable interfaces optimized for phone screens
2. **Role-Based Visual Hierarchy**: Distinct layouts for Admin/Student/Teacher views
3. **Data Legibility**: Tables, cards, and lists designed for quick information parsing
4. **Trust & Professionalism**: Educational brand voice with approachable, modern aesthetics

---

## Typography System

**Font Family**: 
- Primary: Inter or DM Sans (Google Fonts CDN)
- Headings: Font weight 600-700
- Body: Font weight 400-500

**Scale**:
- Page titles: text-2xl md:text-3xl (mobile/desktop)
- Section headers: text-lg md:text-xl
- Card titles: text-base font-semibold
- Body text: text-sm md:text-base
- Labels/captions: text-xs md:text-sm

---

## Layout System

**Spacing Units**: Consistent use of Tailwind units: **2, 3, 4, 6, 8, 12, 16**

**Mobile Grid**: Single column with full-width cards (px-4 container padding)

**Desktop Grid**: 
- Dashboard: Sidebar (w-64) + Main content area
- Cards: Grid with gap-4 to gap-6
- Forms: Max-width containers (max-w-2xl)

**Vertical Rhythm**: py-6 for mobile sections, py-8 to py-12 for desktop

---

## Component Library

### Navigation
- **Mobile**: Bottom navigation bar (fixed) with 4 icons for primary sections
- **Desktop**: Left sidebar with role-based menu items
- Active states: Background highlight + icon color change

### Dashboard Cards
- **Class Schedule Card**: Border, rounded-lg, p-4 to p-6
  - Header with icon + title
  - Time/date display prominently
  - Status badges (upcoming/completed/cancelled)
  - Action buttons below

- **Credit Display**: Large number (text-4xl), label below, icon accent
  - Progress indicator for credit usage
  - Positioned top of student dashboard

### Data Tables (Admin View)
- Responsive: Cards on mobile, table on desktop (hidden md:table)
- Zebra striping for row differentiation
- Sticky headers on scroll
- Sort indicators on column headers

### Forms
- **Leave Request Form**:
  - Full-width inputs with labels above
  - Textarea for reason (min-h-32)
  - Date/time pickers with clear formatting
  - Submit button: Full-width on mobile, auto on desktop

### Status Badges
- Pill shape: rounded-full, px-3, py-1, text-xs font-medium
- Variants: Pending, Approved, Rejected, Completed, Upcoming

### Action Buttons
- Primary CTA: Full-width on mobile, px-6 py-3, rounded-lg, font-medium
- Secondary: Outline variant
- Icon buttons: Square (h-10 w-10), rounded-md

### Calendar/Schedule View
- Week view on desktop (7-column grid)
- Day view on mobile (stacked cards)
- Time slots clearly marked
- Click to view class details (modal)

---

## Page-Specific Layouts

### Student Dashboard
1. **Credit Widget** (top): Large display with icon
2. **Upcoming Classes** (grid): 2 cards showing next sessions
3. **Quick Actions**: Request leave button (prominent)
4. **Recent Activity**: List of past classes with attendance status

### Teacher Dashboard
1. **Today's Schedule** (hero section): Current/next class prominent
2. **Weekly Calendar**: Week grid with all assigned classes
3. **Student List**: Accordion or tabs for different groups
4. **Zoom Link**: Quick copy button, always visible

### Admin Dashboard
1. **Stats Row**: 4 metric cards (total students, active classes, pending requests, revenue)
2. **Pending Actions**: Leave requests table (priority)
3. **Class Management**: Full calendar view with filters
4. **User Management**: Searchable table with role badges

---

## Authentication Pages

- **Login/Register**: Centered card (max-w-md), minimal design
- Form fields stacked with generous spacing (space-y-4)
- Social auth buttons below divider
- Logo + tagline at top of card

---

## Interactions & States

- **Loading**: Skeleton screens for data tables/cards (animate-pulse)
- **Empty States**: Icon + message + CTA (centered, py-12)
- **Error States**: Alert banner with icon (top of section)
- **Hover**: Subtle scale or shadow increase on cards
- **Focus**: Clear outline on form inputs (ring-2)

---

## Responsive Breakpoints

- Mobile: Base (< 768px) - single column, bottom nav
- Tablet: md (768px+) - 2-column grids where appropriate
- Desktop: lg (1024px+) - sidebar nav, 3-column grids, tables

---

## Accessibility

- All interactive elements: min-h-11 touch target
- Form labels: Consistent association with inputs
- Error messages: aria-live regions
- Color contrast: Text meets WCAG AA standards (handled in color phase)
- Keyboard navigation: Clear focus indicators throughout

---

## Images

**Hero Image**: None required - this is a utility application focused on data and functionality.

**Profile Pictures**: 
- User avatars in navigation and user lists (h-8 w-8 rounded-full)
- Fallback to initials in colored circle if no image

**Icons**: Use Lucide React library exclusively for consistency across all UI elements.