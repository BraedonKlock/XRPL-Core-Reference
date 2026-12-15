export const SITE_NAME = 'XRPLD C++ Reference';
export const HOME_PAGE_TITLE = `${SITE_NAME} | XRP Ledger Core (formerly rippled)`;
export const SITE_TAGLINE =
  "Explore the C++ internals of xrpld (formerly rippled), the XRP Ledger's core server implementation.";
export const DATASET_BASE_URL = `${import.meta.env.BASE_URL}data/`;
export const TRANSACTION_REFERENCE_BASE_URL = `${import.meta.env.BASE_URL}reference-data/transactions/`;
export const XRPL_KNOWN_AMENDMENTS_URL = 'https://xrpl.org/resources/known-amendments';
export const THEME_STORAGE_KEY = 'xcr-theme';
export const START_SYMBOL = 'xrpl::Application';
export const ARCHITECTURE_SYMBOLS = Object.freeze([
  'xrpl::Application',
  'xrpl::ApplicationImp',
  'xrpl::ServiceRegistry',
  'xrpl::LedgerMaster',
  'xrpl::NetworkOPs',
  'xrpl::OpenLedger',
  'xrpl::TxQ',
  'xrpl::Overlay',
]);
export const ESSENTIAL_TYPES = Object.freeze([
  'xrpl::STObject',
  'xrpl::STTx',
  'xrpl::STLedgerEntry',
  'xrpl::STAmount',
  'xrpl::AccountID',
  'xrpl::uint256',
  'xrpl::TER',
  'xrpl::ReadView',
  'xrpl::ApplyView',
  'xrpl::Transactor',
]);
export const FEATURED_NAMESPACES = Object.freeze([
  'xrpl',
  'xrpl::transactions',
  'xrpl::ledger_entries',
  'xrpl::keylet',
  'xrpl::rpc',
  'xrpl::node_store',
  'xrpl::peer_finder',
  'xrpl::resource',
]);
export const DEVELOPER_RESOURCES = Object.freeze([
  { title: 'XRPL Documentation', url: 'https://xrpl.org/docs' },
  { title: 'XRPL Commons Academy', url: 'https://academy.xrpl-commons.org/' },
  { title: 'Learn XRPL', url: 'https://learn.xrpl.org/' },
]);
export const CONTRIBUTION_REPOSITORY_URL = 'https://github.com/BraedonKlock/XRPL-Core-Reference';
export const DEVELOPER_NOTES_GUIDE_URL = `${CONTRIBUTION_REPOSITORY_URL}/blob/main/developer-notes/README.md`;
