import { Link } from 'react-router';
import { EmptyState } from '../components/feedback/EmptyState.jsx';
import { HOME_ROUTE } from '../config/routes.js';
import { SITE_NAME } from '../config/site.js';

export function NotFoundPage() {
  return (
    <>
      <title>{`Page not found – ${SITE_NAME}`}</title>
      <meta name="robots" content="noindex" />
      <EmptyState title="Page not found" headingLevel={1}>
        <p>
          This address does not match any page.{' '}
          <Link className="inline-link" to={HOME_ROUTE}>
            Return to the overview
          </Link>
          .
        </p>
      </EmptyState>
    </>
  );
}
