import { supabase } from "@/utils/supabase/supabaseClient";
import { DEMO_EMAIL, DEMO_PASSWORD } from "@/utils/demo";
import { clearDemoLocalState } from "@/utils/demoLocalState";
import type { Session } from "@supabase/supabase-js";
import { createContext, useContext, useEffect, useRef, useState } from "react";
import { z } from "zod";
import { toast } from "sonner";

type Credentials = {
	email: string;
	password: string;
	metadata?: {
		first_name?: string;
		last_name?: string;
	};
};

type AuthResult<T = unknown> =
	| { success: true; data: T }
	| { success: false; error: string | unknown };

interface AuthContextType {
	signUpWithEmail: (creds: Credentials) => Promise<AuthResult>;
	signInWithEmail: (creds: Credentials) => Promise<AuthResult>;
	/** One-click sign-in into the seeded public demo workspace. */
	signInWithDemo: () => Promise<AuthResult>;
	signInWithGoogle: () => Promise<AuthResult>;
	signInWithGitHub: () => Promise<AuthResult>;
	signOut: () => Promise<void>;
	session: Session | null;
	isLoadingSession: boolean;
	user: { [key: string]: string | boolean } | undefined;
}

const credentialsSchema = z.object({
	email: z.email("Please provide a valid email address"),
	password: z.string().min(6, "Password must be at least 6 characters"),
});

const AuthContext = createContext<AuthContextType | null>(null);

const buildUserFromSession = (
	session: Session | null
): { [key: string]: string | boolean } | undefined => {
	if (!session?.user) return undefined;

	const provider = localStorage.getItem("provider");
	const identity = session.user.identities?.find(
		(identity) => identity.provider === provider
	);

	// Prefer the identity's data but always layer the user's metadata on top
	// (first_name, last_name, full_name, avatar_url). Email signups and the
	// seeded demo account keep their names there, so profile UI always renders.
	const identityData =
		identity?.identity_data ??
		session.user.identities?.[0]?.identity_data ??
		{};
	return {
		...identityData,
		...session.user.user_metadata,
	};
};

export const AuthContextProvider = ({
	children,
}: {
	children: React.ReactNode;
}) => {
	const [session, setSession] = useState<Session | null>(null);
	const [isLoadingSession, setIsLoadingSession] = useState<boolean>(true);
	const [user, setUser] = useState<{ [key: string]: string | boolean }>();
	const demoSignInPendingRef = useRef(false);

	const signUpWithEmail = async ({
		email,
		password,
		metadata,
	}: Credentials): Promise<AuthResult> => {
		const parsed = credentialsSchema.safeParse({ email, password });
		if (!parsed.success) {
			return {
				success: false,
				error: parsed.error.issues[0]?.message ?? "Invalid input",
			};
		}

		const { data, error } = await supabase.auth.signUp({
			email: email.toLowerCase(),
			password,
			options: {
				data: {
					first_name: metadata?.first_name,
					last_name: metadata?.last_name,
					full_name: `${metadata?.first_name} ${metadata?.last_name}`.trim(),
				},
			},
		});

		if (error) {
			console.error("Error signing up: ", error);
			return { success: false, error: error.message ?? String(error) };
		}

		localStorage.setItem("provider", "email");
		localStorage.setItem("orbit_desk_returning_user", "true");
		toast.success("Sign-up successful.");
		return { success: true, data };
	};

	const signInWithGoogle = async (): Promise<AuthResult> => {
		const redirectTo = `${window.location.origin}/auth/v1/callback`; // ensure this matches Supabase settings
		const { data, error } = await supabase.auth.signInWithOAuth({
			provider: "google",
			options: { redirectTo, queryParams: { prompt: "select_account" } },
		});

		if (error) {
			console.error("Error signing up with Google: ", error);
			return { success: false, error: error.message ?? String(error) };
		}

		localStorage.setItem("provider", "google");
		localStorage.setItem("orbit_desk_returning_user", "true");
		return { success: true, data };
	};

	const signInWithGitHub = async (): Promise<AuthResult> => {
		const redirectTo = `${window.location.origin}/auth/v1/callback`;
		const { data, error } = await supabase.auth.signInWithOAuth({
			provider: "github",
			options: {
				redirectTo,
				queryParams: { prompt: "select_account" },
			},
		});

		if (error) {
			console.error("Error signing up with Google: ", error);
			return { success: false, error: error.message ?? String(error) };
		}

		localStorage.setItem("provider", "github");
		localStorage.setItem("orbit_desk_returning_user", "true");
		return { success: true, data };
	};

	const signInWithEmail = async ({
		email,
		password,
	}: Credentials): Promise<AuthResult> => {
		const parsed = credentialsSchema.safeParse({ email, password });
		if (!parsed.success) {
			return {
				success: false,
				error: parsed.error.issues[0]?.message ?? "Invalid input",
			};
		}

		try {
			const { data, error } = await supabase.auth.signInWithPassword({
				email: email.toLowerCase(),
				password,
			});

			if (error) {
				console.error("Sign-in error:", error);
				return { success: false, error: error.message ?? String(error) };
			}

			localStorage.setItem("provider", "email");
			localStorage.setItem("orbit_desk_returning_user", "true");
			toast.success("Signed in successfully");
			return { success: true, data };
		} catch (err: unknown) {
			console.error("Unexpected error during sign-in:", err);
			return {
				success: false,
				error: "An unexpected error occurred. Please try again.",
			};
		}
	};

	const signInWithDemo = async (): Promise<AuthResult> => {
		// Hold back session publication until the demo data reset + local cache
		// cleanup finish, so mounted providers never fetch pre-reset rows.
		demoSignInPendingRef.current = true;
		try {
			const { data, error } = await supabase.auth.signInWithPassword({
				email: DEMO_EMAIL,
				password: DEMO_PASSWORD,
			});

			if (error) {
				demoSignInPendingRef.current = false;
				console.error("Demo sign-in error:", error);
				return { success: false, error: error.message ?? String(error) };
			}

			// Each demo entry starts from the initial sample workspace so
			// visitors never inherit another visitor's temporary edits.
			const { error: resetError } = await supabase.rpc(
				"reset_demo_workspace"
			);
			if (resetError) {
				console.error("Demo workspace reset error:", resetError);
				demoSignInPendingRef.current = false;
				try {
					await supabase.auth.signOut();
				} catch (signOutError) {
					console.error("Failed to sign out after demo reset error:", signOutError);
				}
				setSession(null);
				setUser(undefined);
				setIsLoadingSession(false);
				return {
					success: false,
					error: "Could not start the demo. Please try again.",
				};
			}

			await clearDemoLocalState();

			localStorage.setItem("provider", "email");
			localStorage.setItem("orbit_desk_returning_user", "true");
			demoSignInPendingRef.current = false;
			setSession(data.session);
			setUser(buildUserFromSession(data.session));
			setIsLoadingSession(false);
			return { success: true, data };
		} catch (err: unknown) {
			console.error("Unexpected demo sign-in error:", err);
			demoSignInPendingRef.current = false;
			try {
				await supabase.auth.signOut();
			} catch (signOutError) {
				console.error("Failed to sign out after demo sign-in error:", signOutError);
			}
			setSession(null);
			setUser(undefined);
			setIsLoadingSession(false);
			return {
				success: false,
				error: "Could not start the demo. Please try again.",
			};
		}
	};

	// Sign out
	const signOut = async () => {
		const wasDemo = session?.user?.email === DEMO_EMAIL;
		const { error } = await supabase.auth.signOut();
		if (error) {
			console.error("Error signing out:", error);
			toast.error("Error signing out");
			return;
		}
		if (wasDemo) {
			await clearDemoLocalState();
		}
		localStorage.removeItem("provider");
	};

	useEffect(() => {
		supabase.auth.getSession().then(({ data: { session } }) => {
			if (demoSignInPendingRef.current) return;
			setSession(session);
			setIsLoadingSession(false);
			setUser(buildUserFromSession(session));
		});

		const { data: subscription } = supabase.auth.onAuthStateChange(
			(_event, session) => {
				if (demoSignInPendingRef.current) return;
				setSession(session);
				setIsLoadingSession(false);
				setUser(buildUserFromSession(session));
			}
		);

		return () => {
			subscription?.subscription?.unsubscribe?.();
		};
	}, []);

	const values = {
		signUpWithEmail,
		signInWithEmail,
		signInWithDemo,
		session,
		signOut,
		signInWithGoogle,
		signInWithGitHub,
		isLoadingSession,
		user,
	};

	return <AuthContext.Provider value={values}>{children}</AuthContext.Provider>;
};

export const UserAuth = () => {
	const ctx = useContext(AuthContext);
	if (!ctx) throw new Error("UserAuth must be used within AuthContextProvider");
	return ctx;
};
