import { lazy } from "react";
import DashboardLayout from "@/components/Dashboard/DashboardLayout";
import PublicGuard from "@/components/PublicGuard";
import RootRedirect from "@/components/RootRedirect";
import React from "react";

// Route-level code splitting: dashboard screens (and their heavy dependencies
// such as Recharts) load on demand instead of shipping in the landing bundle.
const AuthCallback = lazy(() => import("@/components/Auth/AuthCallBack"));
const CurrencyScreen = lazy(() => import("@/screens/Dashboard/Currency"));
const FinanceScreen = lazy(() => import("@/screens/Dashboard/Finance"));
const HomeScreen = lazy(() => import("@/screens/Dashboard/Home"));
const FocusScreen = lazy(() => import("@/screens/Focus/Focus"));
const SingleFinanceScreen = lazy(() => import("@/screens/Dashboard/SingleFinance"));
const TaskManagerScreen = lazy(() => import("@/screens/Dashboard/TaskManager"));
const WorldClockScreen = lazy(() => import("@/screens/Dashboard/WorldClock"));
const LandingScreen = lazy(() => import("@/screens/Landing/Landing"));
const LoginScreen = lazy(() => import("@/screens/Login/Login"));
const NotFound = lazy(() => import("@/screens/NotFound/NotFound"));
const SignUpScreen = lazy(() => import("@/screens/SignUp/SignUp"));

export type AppRoute = {
	path: string;
	element: React.ReactElement;
	protected?: boolean;
	children?: AppRoute[];
};

const routes: AppRoute[] = [
	{ path: "/", element: <RootRedirect /> },

	{ path: "/auth/v1/callback", element: <AuthCallback /> },

	// Full-screen distraction-free Focus workspace (no dashboard sidebar).
	{ path: "/focus", element: <FocusScreen />, protected: true },

	{
		path: "/dashboard",
		element: <DashboardLayout />,
		protected: true,
		children: [
			{ path: "", element: <HomeScreen /> },
			{ path: "world-clock", element: <WorldClockScreen /> },
			{ path: "currency", element: <CurrencyScreen /> },
			{
				path: "finance",
				element: <FinanceScreen />,
			},
			{ path: "finance/income", element: <SingleFinanceScreen /> },
			{ path: "finance/expense", element: <SingleFinanceScreen /> },
			{ path: "task-manager", element: <TaskManagerScreen /> },
		],
	},

	{
		path: "/landing",
		element: (
			<PublicGuard>
				<LandingScreen />
			</PublicGuard>
		),
	},
	{
		path: "/login",
		element: (
			<PublicGuard>
				<LoginScreen />
			</PublicGuard>
		),
	},
	{
		path: "/sign-up",
		element: (
			<PublicGuard>
				<SignUpScreen />
			</PublicGuard>
		),
	},

	{ path: "*", element: <NotFound /> },
];

export default routes;
