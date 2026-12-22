import { AuthContextProvider, UserAuth } from "@/context/AuthContext";
import { CryptoProvider } from "@/context/CryptoContext";
import { CurrencyProvider } from "@/context/CurrencyContext";
import { FinanceProvider } from "@/context/FinanceContext";
import { FxRatesProvider } from "@/context/FxRatesContext";
import { MusicPlayerProvider } from "@/context/MusicPlayerContext";
import { TaskManagerProvider } from "@/context/TaskManagerContext";
import { ThemeProvider } from "@/context/ThemeContext";
import { WorldClockProvider } from "@/context/WorldClockContext";
import useNetworkStatus from "@/hooks/useNetworkStatus";
import OfflineScreen from "@/screens/Offline/Offline";
import { subscribeToPushNotifications } from "@/utils/pushNotifications";
import React, { useEffect } from "react";
import { BrowserRouter } from "react-router-dom";

const ProvidersInner = ({ children }: { children: React.ReactNode }) => {
	const { isOnline } = useNetworkStatus();
	const { session } = UserAuth();
	const userId = session?.user?.id;

	useEffect(() => {
		if (!userId) return;

		void subscribeToPushNotifications();
	}, [userId]);

	if (!isOnline && !session) {
		return <OfflineScreen />;
	}

	return <main className='flex-grow'>{children}</main>;
};

const Providers = ({ children }: { children: React.ReactNode }) => {
	return (
		<BrowserRouter>
			<AuthContextProvider>
				<ThemeProvider>
					<FxRatesProvider>
						<MusicPlayerProvider>
							<WorldClockProvider>
								<CurrencyProvider>
									<CryptoProvider>
										<FinanceProvider>
											<TaskManagerProvider>
												<ProvidersInner>{children}</ProvidersInner>
											</TaskManagerProvider>
										</FinanceProvider>
									</CryptoProvider>
								</CurrencyProvider>
							</WorldClockProvider>
						</MusicPlayerProvider>
					</FxRatesProvider>
				</ThemeProvider>
			</AuthContextProvider>
		</BrowserRouter>
	);
};

export default Providers;
