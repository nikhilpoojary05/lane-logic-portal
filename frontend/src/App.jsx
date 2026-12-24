import { lazy, Suspense } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { Box, CircularProgress } from '@mui/material';

import Login from './pages/Login';
import ProtectedRoute from './Component/ProtectedRoute';
import { FeedbackProvider } from './Component/Feedback';
import AdminNavbar from './Component/AdminNavbar';
import StaffNavbar from './Component/StaffNavbar';

// Every page except login loads on first visit, so applicants never download the
// admin pages (and their data grid), and admins never download the applicant pages.
const Register = lazy(() => import('./pages/Register'));
const ForgotPassword = lazy(() => import('./pages/ForgotPassword'));

const AdminDash = lazy(() => import('./pages/admin/AdminDash'));
const Settings = lazy(() => import('./pages/admin/Settings'));
const ManageUsers = lazy(() => import('./pages/admin/ManageUser'));
const ManageLLR = lazy(() => import('./pages/admin/ManageLLR'));
const ManageDL = lazy(() => import('./pages/admin/ManageDL'));
const AuditLog = lazy(() => import('./pages/admin/AuditLog'));
const ManageVehicles = lazy(() => import('./pages/shared/ManageVehicles'));

const StaffDash = lazy(() => import('./pages/staff/StaffDash'));
const EvalDrivingTest = lazy(() => import('./pages/staff/EvalDrivingTest'));
const SettingsStaff = lazy(() => import('./pages/staff/SettingsStaff'));

const Home = lazy(() => import('./pages/user/Home'));
const About = lazy(() => import('./pages/user/About'));
const Services = lazy(() => import('./pages/user/Services'));
const UserDash = lazy(() => import('./pages/user/UserDash'));
const ApplyLLR = lazy(() => import('./pages/user/ApplyLLR'));
const ScheduleTest = lazy(() => import('./pages/user/ScheduleTest'));
const ChangePassword = lazy(() => import('./pages/user/ChangePassword'));
const RoadSigns = lazy(() => import('./pages/user/RoadSigns'));
const MyLicense = lazy(() => import('./pages/user/MyLicense'));
const VerifyLicense = lazy(() => import('./pages/VerifyLicense'));
const MyApplications = lazy(() => import('./pages/user/MyApplications'));

const PageLoading = () => (
    <Box sx={{ display: 'flex', justifyContent: 'center', py: 10 }} role="status" aria-label="Loading page">
        <CircularProgress />
    </Box>
);

// Wrap each page so only the given roles can open it
const only = (roles, page) => <ProtectedRoute allowedRoles={roles}>{page}</ProtectedRoute>;
const ADMIN = ['Admin'];
const STAFF = ['Staff'];
const USER = ['User'];

function App() {
    return (
        <FeedbackProvider>
            <BrowserRouter>
                <Suspense fallback={<PageLoading />}>
                <Routes>
                    <Route path="/" element={<Login />} />
                    <Route path="/login" element={<Navigate to="/" replace />} />
                    <Route path="/Register" element={<Register />} />
                    <Route path="/Forgot-Password" element={<ForgotPassword />} />

                    {/* Public: opened by scanning the QR on a digital license */}
                    <Route path="/verify/:code" element={<VerifyLicense />} />

                    <Route path="/AdminDash" element={only(ADMIN, <AdminDash />)} />
                    <Route path="/admin/manage-user" element={only(ADMIN, <ManageUsers />)} />
                    <Route path="/admin/manage-llr" element={only(ADMIN, <ManageLLR />)} />
                    <Route path="/admin/manage-vehicle" element={only(ADMIN, <ManageVehicles navbar={<AdminNavbar />} />)} />
                    <Route path="/admin/manage-dl" element={only(ADMIN, <ManageDL />)} />
                    <Route path="/admin/audit-log" element={only(ADMIN, <AuditLog />)} />
                    <Route path="/admin/settings" element={only(ADMIN, <Settings />)} />

                    <Route path="/StaffDash" element={only(STAFF, <StaffDash />)} />
                    <Route path="/staff/manage-vehicle" element={only(STAFF, <ManageVehicles navbar={<StaffNavbar />} />)} />
                    <Route path="/staff/eval-driving-test" element={only(STAFF, <EvalDrivingTest />)} />
                    <Route path="/staff/settings" element={only(STAFF, <SettingsStaff />)} />

                    <Route path="/Home" element={only(USER, <Home />)} />
                    <Route path="/About" element={only(USER, <About />)} />
                    <Route path="/Services" element={only(USER, <Services />)} />
                    <Route path="/UserDash" element={only(USER, <UserDash />)} />
                    <Route path="/apply-llr" element={only(USER, <ApplyLLR />)} />
                    <Route path="/schedule-test" element={only(USER, <ScheduleTest />)} />
                    <Route path="/my-applications" element={only(USER, <MyApplications />)} />
                    <Route path="/my-license" element={only(USER, <MyLicense />)} />
                    <Route path="/road-signs" element={only(USER, <RoadSigns />)} />
                    <Route path="/ChangePassword" element={only(USER, <ChangePassword />)} />
                </Routes>
                </Suspense>
            </BrowserRouter>
        </FeedbackProvider>
    );
}

export default App;
