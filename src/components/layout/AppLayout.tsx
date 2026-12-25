import { useQuery } from "@tanstack/react-query";
import { useLocation, useNavigate } from "react-router-dom";
import { Navbar } from "../Navbar";
import { AuthModal } from "../AuthModal";
import { Footer } from "../Footer";
import { SideMenu } from "../SideMenu";
import { HostPayoutBanner } from "../HostPayoutBanner";
import useAuth from "../hooks/useAuth";
import useAppContext from "../hooks/useAppContext";
import { CurrencyModal } from "../CurrencyModal";
import { LanguageModal } from "../LanguageModal";
import { adminCaller } from "../../interceptors/http";
import { logout } from "../../lib/session";
import { StoriesProvider } from "../stories/Stories";

const AppLayout = ({
  children,
  footer = true,
}: {
  children: React.ReactNode;
  footer?: boolean;
}) => {
  const navigate = useNavigate();
  const location = useLocation();
  const { data } = useAuth();
  const {
    isSideMenu,
    setIsSideMenu,
    setIsAuthModal,
    isCurrencyModal,
    setIsCurrencyModal,
    currency,
    setCurrency,
    isLanguageModal,
    setIsLanguageModal,
    language,
    setLanguage,
  } = useAppContext();
  const isLoggedIn = Boolean(data);
  const needsWalletLink =
    isLoggedIn &&
    !String((data as { pedxoWalletEmail?: string })?.pedxoWalletEmail || "").trim();

  const { data: myParties = [] } = useQuery<unknown[]>({
    queryKey: ["my-parties"],
    queryFn: () => adminCaller.get("/parties/mine").then((res) => res.data),
    enabled: needsWalletLink,
    staleTime: 5 * 60 * 1000,
    refetchOnWindowFocus: false,
  });

  const { data: myProperties = [] } = useQuery<unknown[]>({
    queryKey: ["my-properties"],
    queryFn: () => adminCaller.get("/property/mine").then((res) => res.data),
    enabled: needsWalletLink,
    staleTime: 5 * 60 * 1000,
    refetchOnWindowFocus: false,
  });

  const isExistingHostWithoutWallet =
    needsWalletLink &&
    ((Array.isArray(myParties) && myParties.length > 0) ||
      (Array.isArray(myProperties) && myProperties.length > 0));
  const viewMode = location.pathname.includes("host") ? "host" : "guest";

  const goTo = (path: string) => {
    setIsSideMenu(false);
    navigate(path);
  };

  const menuCallbacks = {
    onWallet: () => goTo(viewMode === "host" ? "/host" : "/wallet"),
    onHostEarnings: () => goTo("/host"),
    onGuestPayments: () => goTo("/wallet"),
    onWishlist: () => goTo("/wishlist"),
    onProfile: () => goTo("/profile"),
    onCurrency: () => {
      setIsSideMenu(false);
      setIsCurrencyModal(true);
    },
    onLanguage: () => {
      setIsSideMenu(false);
      setIsLanguageModal(true);
    },
    onTrips: () => goTo("/reservations?tab=trips"),
    onReservations: () =>
      goTo(`/reservations?tab=${viewMode === "host" ? "hosting" : "trips"}`),
    onMessages: () => goTo("/messages"),
    onSwitchView: () => goTo(viewMode === "host" ? "/" : "/host"),
    onSupport: () => goTo("/support"),
    onLogin: () => {
      setIsSideMenu(false);
      setIsAuthModal(true);
    },
    onLogout: () => {
      setIsSideMenu(false);
      logout();
    },
    onClose: () => setIsSideMenu(false),
  };

  return (
    <StoriesProvider>
    <div className="flex flex-col min-h-screen w-full max-w-full overflow-x-clip">
      <Navbar />
      {isExistingHostWithoutWallet && !location.pathname.includes("/host") && (
        <div className="mx-auto w-full max-w-7xl px-4 lg:px-8 pt-4">
          <HostPayoutBanner compact />
        </div>
      )}
      <main className="grow">{children}</main>
      {footer && (
        <Footer
          currency={currency}
          onCurrencyClick={() => setIsCurrencyModal(true)}
          language={language}
          onLanguageClick={() => setIsLanguageModal(true)}
        />
      )}

      {/* <FilterModal
      // isOpen={isFilterModalOpen}
      // onClose={() => setIsFilterModalOpen(false)}
      // filters={filters}
      // onApply={handleFilterApply}
      // filteredCount={filteredListings.length}
      /> */}

      <AuthModal />

      <CurrencyModal
        isOpen={isCurrencyModal}
        onClose={() => setIsCurrencyModal(false)}
        currency={currency}
        onCurrencyChange={setCurrency}
      />

      <LanguageModal
        isOpen={isLanguageModal}
        onClose={() => setIsLanguageModal(false)}
        language={language}
        onLanguageChange={setLanguage}
      />

      <SideMenu
        isOpen={isSideMenu}
        isLoggedIn={isLoggedIn}
        viewMode={viewMode}
        currency={currency}
        language={language}
        callbacks={menuCallbacks}
      />
    </div>
    </StoriesProvider>
  );
};

export default AppLayout;
