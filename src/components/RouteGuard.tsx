import { UserAuth } from "@/context/AuthContext";
import type { JSX } from "react";
import { Navigate, useLocation } from "react-router-dom";
import LoadingScreen from "./Loading/Loading";

const RouteGuard = ({ children }: { children: JSX.Element }) => {
	const { session, isLoadingSession } = UserAuth();
	const location = useLocation();

	if (isLoadingSession) {
		return <LoadingScreen />;
	}

	if (!session) {
		return <Navigate to='/login' state={{ from: location }} replace />;
	}

	return children;
};

export default RouteGuard;
