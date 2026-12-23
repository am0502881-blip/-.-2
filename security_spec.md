# Educational Diploma Security Specification

## 1. Roles & Scopes
- **Owner (`isOwnerEmail()`)**: Verified email `am0502881@gmail.com`. Full global control over Center & Educational Diploma (`tracks`, `cohorts`, `departments`, `courses`, `units`, `lessons`, `members`, `invites`, `joinRequests`, `exams`, `tasks`, `sources`, `questionBank`, `reports`, `auditLogs`).
- **Track Admin (`track_admin`)**: Scoped to `assignedTrackIds` / `trackId` + `adminPermissions`.
- **Department Admin (`dept_admin`)**: Scoped to `departmentId` / `assignedDepartmentIds` + `adminPermissions` (`sources`, `exams`, `tasks`, `notices`, `qna`, `practicum`, `content_approval`, `students_manage`, `dept_reports`).
- **Course Admin (`course_admin`)**: Scoped to `assignedCourseIds` + `adminPermissions`.
- **Student Member (`member`)**: Scoped to their track, specialization (`departmentId`), permitted shared courses (`assignedCourseIds`), private self-exams, and private personal library (`ownerUid == request.auth.uid`).

## 2. Collection Access Matrix
| Collection | Read (`get` / `list`) | Create | Update | Delete |
|---|---|---|---|---|
| `/diplomaTracks/{trackId}` | `isDiplomaMember()` (or public summary via join flow? Wait: join requests form uses public track/dept list or settings! Wait—check LoginScreen!) | `isOwnerEmail()` | `isOwnerEmail()` | `isOwnerEmail()` |
| `/diplomaCohorts/{cohortId}` | `isDiplomaMember()` or `isSignedIn()` (needed for join form) | `isOwnerEmail()` | `isOwnerEmail()` | `isOwnerEmail()` |
| `/diplomaDepartments/{deptId}` | `isDiplomaMember()` (and active `get, list` if `isSignedIn()` for registration modal) | `isOwnerEmail()` | `isOwnerEmail()` | `isOwnerEmail()` |
| `/diplomaCourses/{courseId}` | `isDiplomaMember()` (published or admin) + `isSignedIn()` for shared course catalog selection during registration | `isOwnerEmail()` or `track_admin` | `isOwnerEmail()` or scoped admin | `isOwnerEmail()` |
| `/diplomaUnits/{unitId}` | `isDiplomaMember()` | `isOwnerEmail()` or scoped admin | `isOwnerEmail()` or scoped admin | `isOwnerEmail()` or scoped admin |
| `/diplomaLessons/{lessonId}` | `isDiplomaMember()` | `isOwnerEmail()` or scoped admin | `isOwnerEmail()` or scoped admin | `isOwnerEmail()` or scoped admin |
| `/diplomaQuestionBank/{questionId}` | `isOwnerEmail()` or scoped admin or approved items for `isDiplomaMember()` | `isOwnerEmail()` or scoped admin | `isOwnerEmail()` or scoped admin | `isOwnerEmail()` or scoped admin |
| `/diplomaPersonalLibrary/{itemId}` | Strictly `existing().ownerUid == request.auth.uid` (plus `isOwnerEmail()` disabled for privacy? Let's keep strictly `ownerUid == request.auth.uid`!) | `isDiplomaMember() && incoming().ownerUid == request.auth.uid` | `existing().ownerUid == request.auth.uid && incoming().ownerUid == request.auth.uid` | `existing().ownerUid == request.auth.uid` |
| `/diplomaJoinRequests/{requestId}` | `isOwnerEmail()` or `hasDiplomaAdminPerm(deptId, 'students_manage')` or applicant (`uid == request.auth.uid` or phone/requestId get) | `isSignedIn()` or anonymous? Note: JoinRequests in existing `firestore.rules` require `isSignedIn()`, or let's check how `LoginScreen.tsx` submits join requests! | `isOwnerEmail()` or `students_manage` admin, or applicant updating info when `existing().status == 'needs_info'` | `isOwnerEmail()` |
| `/diplomaTasks/{taskId}/submissions/{subUid}` | Owner, scoped `tasks` admin, or student `subUid == request.auth.uid` | Student can ONLY set `status in ['not_started', 'in_progress', 'submitted', 'late']` and cannot write `receivedByUid/At`, `reviewedByUid/At`, `score`, `adminFeedback`. Only Owner or `tasks` admin can set `'received'`, `'needs_revision'`, `'approved_completed'`, `'reviewed'`. | Same strict transition check | Owner, scoped admin, or student self |
| `/diplomaExams/{examId}` | Private self-exams (`examOrigin == 'student_self' && isPrivate == true`) strictly `existing().createdByUid == request.auth.uid` (or Owner); official exams scoped to dept/shared | `isDiplomaMember()` for private self-exam (`createdByUid == request.auth.uid && examOrigin == 'student_self'`); Owner/admin for official published | Same | Same |
| `/diplomaStudyGroups/{groupId}` | `isDiplomaMember()` (scoped dept or creator/member) | `isDiplomaMember()` | Creator/admin/member join-leave (`memberUids`, `memberNames`, `updatedAt`) | Owner, admin, or creator |
| `/diplomaContentReports/{reportId}` | Owner, scoped admin, or `reporterUid == request.auth.uid` | `isDiplomaMember() && incoming().reporterUid == request.auth.uid && incoming().status == 'open'` | Owner or scoped admin | `isOwnerEmail()` |
| `/diplomaNotifications/{notificationId}` | Owner or recipient (`recipientUid == request.auth.uid` or scoped dept/global) | Owner or `isDiplomaMember()` (system notification on action) | Recipient marking `readByUids` or Owner | `isOwnerEmail()` |
| `/diplomaActivityLogs/{logId}` | Owner or scoped admin | `isDiplomaMember()` with `actorUid == request.auth.uid` | Immutable (`false`) for non-owner | `isOwnerEmail()` |

## 3. Verification Requirement
Notice how `LoginScreen.tsx` checks `joinRequests`: let's verify before finalizing rules whether `LoginScreen.tsx` submits `joinRequests` as unauthenticated user or signs in first!

## 4. Smart Educational Library & Content Production Center Collections
| Collection | Read (`get` / `list`) | Create / Update | Delete |
|---|---|---|---|
| `/curriculumNotebooks/{notebookId}` | `isTeacher()` or `isDiplomaMember()` or (`hasUserLink()` && `status == 'approved'`) | `hasAnyTeacherPerm(['library', 'exams', 'settings'])` + `isValidCurriculumNotebook(incoming())` | `isOwnerEmail()` or `hasTeacherPermission('library')` |
| `/generatedProducts/{productId}` | `isTeacher()` or `isDiplomaMember()` or (`hasUserLink()` && `status == 'approved'` && `sharedWithStudents == true`) | `hasAnyTeacherPerm(['library', 'exams', 'settings'])` + `isValidGeneratedProduct(incoming())` | `isOwnerEmail()` or `hasAnyTeacherPerm(['library', 'exams'])` |
| `/productionJobs/{jobId}` | `hasAnyTeacherPerm(['library', 'exams', 'settings'])` | `hasAnyTeacherPerm(['library', 'exams', 'settings'])` + `isValidProductionJob(incoming())` | `hasAnyTeacherPerm(['library', 'exams', 'settings'])` |
| `/classificationPreferences/{prefId}` | `hasAnyTeacherPerm(['library', 'exams', 'settings'])` | `hasAnyTeacherPerm(['library', 'exams', 'settings'])` + `isValidClassificationPreference(incoming())` | `isOwnerEmail()` or `hasTeacherPermission('library')` |

