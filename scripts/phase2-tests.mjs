// Phase 2 acceptance tests. Run against a local API on :4000 (DEV_AUTH=true).
import { execSync } from 'node:child_process';

const BASE = 'http://localhost:4000';
const ts = Date.now();
const results = [];
let failed = 0;

function check(name, ok, detail = '') {
  results.push({ name, ok, detail });
  if (!ok) failed++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`);
}

async function req(path, { method = 'GET', body, token } = {}) {
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  let json = null;
  try {
    json = await res.json();
  } catch {
    /* no body */
  }
  return { status: res.status, json };
}

function registration(email, overrides = {}) {
  return {
    companyName: 'Test Co ' + ts,
    businessType: 'private_limited',
    pan: 'AAAAA9999A',
    gstin: '',
    officialEmail: email,
    mobile: '9876543210',
    addressLine1: '12 Test Street',
    city: 'Mumbai',
    state: 'Maharashtra',
    pincode: '400001',
    adminFullName: 'Test Admin',
    password: 'StrongPass1!',
    confirmPassword: 'StrongPass1!',
    fyStartMonth: 4,
    ...overrides,
  };
}

async function main() {
  const emailA = `adminA.${ts}@example.test`;
  const emailB = `adminB.${ts}@example.test`;

  // 1. Register company A
  const regA = await req('/api/auth/register-company', { method: 'POST', body: registration(emailA) });
  check('Register company A returns 201', regA.status === 201, `status ${regA.status} ${JSON.stringify(regA.json)}`);
  const tokenA = regA.json?.data?.accessToken;
  const companyA = regA.json?.data?.companyId;
  check('Register returns a dev access token', Boolean(tokenA));

  // 2. Weak password rejected
  const weak = await req('/api/auth/register-company', {
    method: 'POST',
    body: registration(`weak.${ts}@example.test`, { password: 'abc', confirmPassword: 'abc' }),
  });
  check('Weak password rejected (400)', weak.status === 400, `status ${weak.status}`);

  // 3. Bad PAN rejected
  const badPan = await req('/api/auth/register-company', {
    method: 'POST',
    body: registration(`badpan.${ts}@example.test`, { pan: 'BADPAN' }),
  });
  check('Bad PAN rejected (400)', badPan.status === 400, `status ${badPan.status}`);

  // 4. /me shows pending onboarding
  const mePending = await req('/api/auth/me', { token: tokenA });
  check('New company onboarding is pending', mePending.json?.company?.onboardingStatus === 'pending', mePending.json?.company?.onboardingStatus);
  check('/me includes permissions', Array.isArray(mePending.json?.permissions) && mePending.json.permissions.length > 0);

  // 5. Onboarding data + accounts
  const onboard = await req('/api/onboarding', { token: tokenA });
  const accounts = onboard.json?.data?.accounts ?? [];
  check('Onboarding loads default chart of accounts', accounts.length >= 10, `${accounts.length} accounts`);
  const cash = accounts.find((a) => a.code === '1000');
  const equity = accounts.find((a) => a.code === '3000');
  check('Default accounts include cash and equity', Boolean(cash && equity));

  // 6. Unbalanced opening balances rejected
  const unbalanced = await req('/api/onboarding/finish', {
    method: 'POST',
    token: tokenA,
    body: { openingBalances: [{ accountId: cash.id, debit: 1000, credit: 0 }], bankAccounts: [] },
  });
  check('Unbalanced opening balances rejected (400)', unbalanced.status === 400, `status ${unbalanced.status}`);

  // 7. Balanced finish
  const finish = await req('/api/onboarding/finish', {
    method: 'POST',
    token: tokenA,
    body: {
      openingBalances: [
        { accountId: cash.id, debit: 10000, credit: 0 },
        { accountId: equity.id, debit: 0, credit: 10000 },
      ],
      bankAccounts: [{ name: 'HDFC Current', type: 'bank', openingBalance: 10000 }],
    },
  });
  check('Balanced opening balances accepted (201)', finish.status === 201, `status ${finish.status} ${JSON.stringify(finish.json)}`);

  // 8. Onboarding complete and dashboard reachable
  const meDone = await req('/api/auth/me', { token: tokenA });
  check('Onboarding marked completed', meDone.json?.company?.onboardingStatus === 'completed', meDone.json?.company?.onboardingStatus);
  const dash = await req('/api/dashboard', { token: tokenA });
  check('Dashboard reachable after onboarding (200)', dash.status === 200, `status ${dash.status}`);

  // 9. Employee is blocked from settings and users
  const empEmail = `employee.${ts}@example.test`;
  const empId = 'aaaaaaaa-0000-4000-8000-00000000000e';
  execSync(
    `docker exec -i finora-db psql -U finora -d finora -v ON_ERROR_STOP=1 -c "insert into company_members (company_id,user_id,email,full_name,role,status,onboarding) values ('${companyA}','${empId}','${empEmail}','Test Employee','employee','active','completed') on conflict (company_id,user_id) do nothing;"`,
    { stdio: 'ignore' },
  );
  const empLogin = await req('/api/auth/dev-login', { method: 'POST', body: { email: empEmail } });
  const tokenEmp = empLogin.json?.accessToken;
  check('Employee dev-login works', Boolean(tokenEmp));
  const empUsers = await req('/api/users', { token: tokenEmp });
  check('Employee blocked from /api/users (403)', empUsers.status === 403, `status ${empUsers.status}`);
  const empCompany = await req('/api/company', { token: tokenEmp });
  check('Employee blocked from /api/company (403)', empCompany.status === 403, `status ${empCompany.status}`);

  // 10. Company isolation: A cannot touch B's members
  const regB = await req('/api/auth/register-company', { method: 'POST', body: registration(emailB) });
  const tokenB = regB.json?.data?.accessToken;
  check('Register company B returns 201', regB.status === 201, `status ${regB.status}`);
  const usersB = await req('/api/users', { token: tokenB });
  const memberB = usersB.json?.data?.[0]?.id;
  check('Company B lists its own member', Boolean(memberB));
  const crossPatch = await req(`/api/users/${memberB}/role`, {
    method: 'PATCH',
    token: tokenA,
    body: { role: 'accountant' },
  });
  check('Company A admin cannot change Company B user (404)', crossPatch.status === 404, `status ${crossPatch.status}`);

  // 11. Forgot password flow
  const forgot = await req('/api/auth/forgot-password', { method: 'POST', body: { email: emailA } });
  check('Forgot password returns ok', forgot.status === 200 && forgot.json?.data?.sent === true, `status ${forgot.status}`);

  // 12. Passwords are not stored anywhere outside Supabase Auth
  const pwColumns = execSync(
    `docker exec -i finora-db psql -U finora -d finora -t -c "select count(*) from information_schema.columns where table_schema='public' and column_name ilike '%password%';"`,
  )
    .toString()
    .trim();
  check('No password column in the database', pwColumns === '0', `count=${pwColumns}`);

  console.log(`\n${results.length - failed}/${results.length} checks passed.`);
  process.exit(failed === 0 ? 0 : 1);
}

main().catch((error) => {
  console.error('Test run crashed:', error);
  process.exit(2);
});
