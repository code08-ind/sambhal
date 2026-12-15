import { Redirect } from 'expo-router';

/** An old or mistyped link: start from the beginning, which sends each user to the right place */
export default function NotFound() {
  return <Redirect href="/" />;
}
