import { Link } from 'react-router-dom';

import { AuthShell } from './AuthShell';
import { Field } from '../../components/ui/Form';
import { useLoadedSession } from '../../context/SessionContext';

const linkClass = 'font-bold text-[var(--color-sage-text)] underline';

export function LoginPage() {
  const { messName } = useLoadedSession();
  return (
    <AuthShell
      title="Log in"
      intro={messName}
      submitLabel="Log in"
      endpoint="/login"
      footer={
        <>
          <p>
            New here?{' '}
            <Link to="/register" className={linkClass}>
              Create a student account
            </Link>
          </p>
          <p className="mt-2 text-[12.5px]">Forgot your password? Your mess office can reset it.</p>
        </>
      }
    >
      <Field label="Email" name="email" type="email" autoComplete="username" required />
      <Field
        label="Password"
        name="password"
        type="password"
        autoComplete="current-password"
        required
      />
    </AuthShell>
  );
}

export function RegisterPage() {
  const { messName } = useLoadedSession();
  return (
    <AuthShell
      title="Create your account"
      intro={`Tell ${messName} when you’re eating.`}
      submitLabel="Create account"
      endpoint="/register"
      footer={
        <Link to="/login" className={linkClass}>
          I already have an account
        </Link>
      }
    >
      <Field
        label="Join code"
        name="joinCode"
        hint="Your mess office has this code."
        autoComplete="off"
        required
      />
      <Field label="Name" name="name" autoComplete="name" maxLength={80} required />
      <Field label="Room" name="room" maxLength={40} required />
      <Field label="Email" name="email" type="email" autoComplete="username" required />
      <Field
        label="Password"
        name="password"
        type="password"
        autoComplete="new-password"
        minLength={8}
        hint="At least 8 characters."
        required
      />
    </AuthShell>
  );
}

export function SetupPage() {
  return (
    <AuthShell
      title="Set up your mess"
      intro="Create the first staff account. Students join afterwards with a code."
      submitLabel="Set up mess"
      endpoint="/setup"
    >
      <Field
        label="Setup code"
        name="code"
        hint="Printed in the server log when it starts."
        autoComplete="off"
        required
      />
      <Field label="Mess name" name="messName" maxLength={80} required />
      <Field label="Your name" name="name" autoComplete="name" maxLength={80} required />
      <Field label="Email" name="email" type="email" autoComplete="username" required />
      <Field
        label="Password"
        name="password"
        type="password"
        autoComplete="new-password"
        minLength={8}
        hint="At least 8 characters."
        required
      />
    </AuthShell>
  );
}
