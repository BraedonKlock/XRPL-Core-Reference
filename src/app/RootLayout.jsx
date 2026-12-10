import { useCallback, useState } from 'react';
import { Outlet, ScrollRestoration, useLocation } from 'react-router';
import { AppShell } from '../components/layout/AppShell.jsx';
import { symbolPathFromPathname } from '../config/routes.js';
import { NamespaceTree } from '../features/navigation/components/NamespaceTree.jsx';
import { TransactionReferenceTree } from '../features/transactions/components/TransactionReferenceTree.jsx';
import { useTransactionIndex } from '../features/transactions/hooks/useTransactionReference.js';
import { SearchBox } from '../features/search/components/SearchBox.jsx';
import { nearestNavigablePath } from '../features/navigation/utils/navigable-path.js';
import { useDataset } from '../hooks/useDataset.js';

export function RootLayout() {
  const { manifest, navigation, directory, upstreamLicenseUrl } = useDataset();
  const location = useLocation();
  const transactionIndex = useTransactionIndex();
  const [isNavigationOpen, setNavigationOpen] = useState(false);
  const locationKey = `${location.pathname}${location.hash}`;
  const [locationWhenOpened, setLocationWhenOpened] = useState(locationKey);

  if (locationKey !== locationWhenOpened) {
    setLocationWhenOpened(locationKey);
    setNavigationOpen(false);
  }

  const toggleNavigation = useCallback(() => setNavigationOpen((isOpen) => !isOpen), []);
  const closeNavigation = useCallback(() => setNavigationOpen(false), []);
  const activePath = nearestNavigablePath(symbolPathFromPathname(location.pathname), directory);

  return (
    <AppShell
      source={manifest.source}
      search={<SearchBox />}
      generatedAt={manifest.generation.generatedAt}
      upstreamLicenseUrl={upstreamLicenseUrl}
      isNavigationOpen={isNavigationOpen}
      onToggleNavigation={toggleNavigation}
      onCloseNavigation={closeNavigation}
      navigation={<NamespaceTree roots={navigation.roots} activePath={activePath} />}
      transactionNavigation={
        transactionIndex.status === 'error' ? null : (
          <TransactionReferenceTree index={transactionIndex.value} />
        )
      }
    >
      <Outlet />
      <ScrollRestoration />
    </AppShell>
  );
}
