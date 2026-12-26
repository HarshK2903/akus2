import {Empty} from '../components/Feedback.tsx';
import {WLink} from '../components/Nav.tsx';
import {Page} from '../components/Page.tsx';

export function Missing(){
  return <Page title="Page unavailable"><Empty title="This address does not match a page in your workspace." action={<WLink className="button primary" to="/app/home">Return to Home</WLink>}>Use the menu, or press Ctrl K to find a page.</Empty></Page>;
}
