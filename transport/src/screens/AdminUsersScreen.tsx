import React, { useState } from 'react';
import { EmptyState } from '../components/EmptyState';
import { MaterialIcon } from '../components/MaterialIcon';
import { Modal } from '../components/Modal';
import { PageHeader } from '../components/PageHeader';
import { UserAvatar } from '../components/UserAvatar';
import { AVATAR_PRESETS } from '../constants/assets';
import { useApp } from '../context/AppContext';
import type { UserRole } from '../types';

const ALL_USER_ROLES: UserRole[] = [
  'customer',
  'admin',
  'sales',
  'dubai_agent',
  'transport_operator',
];

export function AdminUsersScreen() {
  const {
    authUser,
    staffRole,
    users,
    createUser,
    updateUserRole,
    deleteUser,
    lastInviteCode,
    clearLastInviteCode,
    isMutating,
    goBack,
    showToast,
    t,
    formatNumber,
    localizeText,
    roleLabel,
  } = useApp();
  const [showAddModal, setShowAddModal] = useState(false);
  const [roleFilter, setRoleFilter] = useState<'all' | UserRole>('all');

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<UserRole>('customer');
  const [avatarUrl, setAvatarUrl] = useState<string>(AVATAR_PRESETS[0].url);
  const [formError, setFormError] = useState('');

  const isSuperAdmin = staffRole === 'admin';
  const activeUsersCount = users.length;
  const visibleUsers =
    roleFilter === 'all' ? users : users.filter((u) => u.role === roleFilter);

  const openAddModal = () => {
    setFormError('');
    setShowAddModal(true);
  };

  const closeAddModal = () => {
    setFormError('');
    setShowAddModal(false);
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    if (!name.trim() || !email.trim()) {
      setFormError(t.adminUsers.errRequired);
      return;
    }
    if (password && password.length < 6) {
      setFormError(t.adminUsers.errPassLength);
      return;
    }
    const label = roleLabel(role);
    await createUser({
      name: name.trim(),
      email: email.trim(),
      phone: phone.trim() || '09120000000',
      role,
      roleLabel: label,
      subtitle: `${email.trim()} · ${label}`,
      password: password || undefined,
      avatarUrl: avatarUrl || undefined,
    });
    setName('');
    setEmail('');
    setPhone('');
    setPassword('');
    setAvatarUrl(AVATAR_PRESETS[0].url);
    setFormError('');
    setShowAddModal(false);
  };

  const handleCopyInvite = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      showToast(t.adminUsers.toastInviteCopied);
    } catch {
      showToast(t.adminUsers.toastInviteCode(code));
    }
  };

  return (
    <div className="min-h-screen w-full bg-canvas flex flex-col justify-between pb-24 lg:pb-10">
      <PageHeader
        title={t.adminUsers.title}
        kicker={t.adminUsers.kicker}
        onBack={goBack}
        actions={
          isSuperAdmin ? (
            <button
              type="button"
              onClick={openAddModal}
              aria-label={t.adminUsers.newUserAria}
              className="inline-flex items-center justify-center w-10 h-10 lg:w-auto lg:px-gutter-lg lg:gap-gutter-xs rounded-full bg-cta text-on-cta hover:opacity-90 transition-opacity whitespace-nowrap shrink-0"
            >
              <MaterialIcon name="person_add" className="text-title-md" />
              <span className="hidden lg:inline font-label text-label-sm">
                {t.adminUsers.newUserBtn}
              </span>
            </button>
          ) : undefined
        }
      />

      <main className="px-page-margin lg:px-0 flex flex-col gap-gutter-lg flex-1">
        {lastInviteCode && (
          <section className="rounded-lg bg-surface-card border border-accent card-elevated p-gutter-lg flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md">
            <div className="flex flex-col gap-gutter-xs">
              <span className="font-title text-label-lg text-brand">
                {t.adminUsers.inviteIssuedFor}{' '}
                <span className="bidi-ltr text-ink">{lastInviteCode.email}</span>
              </span>
              <span className="font-body text-body-md text-ink-muted">
                {t.adminUsers.inviteInstructions}
              </span>
            </div>
            <div className="flex items-center gap-gutter-sm shrink-0">
              <code className="bidi-ltr px-gutter-md py-gutter-xs rounded-md bg-surface-subtle border border-line font-title text-title-md text-ink tabular-nums">
                {lastInviteCode.code}
              </code>
              <button
                type="button"
                onClick={() => void handleCopyInvite(lastInviteCode.code)}
                className="rounded-full bg-cta text-on-cta px-gutter-md py-gutter-xs font-label text-label-sm hover:opacity-90 transition-opacity"
              >
                {t.adminUsers.copyCode}
              </button>
              <button
                type="button"
                onClick={clearLastInviteCode}
                aria-label={t.adminUsers.closeInviteBanner}
                className="w-9 h-9 rounded-full bg-surface-subtle border border-line inline-flex items-center justify-center text-ink-muted hover:text-ink transition-colors"
              >
                <MaterialIcon name="close" className="text-title-md" />
              </button>
            </div>
          </section>
        )}

        <section className="grid grid-cols-2 lg:grid-cols-4 gap-gutter-sm lg:gap-gutter-md">
          <div className="rounded-lg bg-surface-card border border-line card-elevated p-gutter-md lg:p-gutter-lg flex flex-col gap-gutter-xs">
            <span className="font-label text-label-sm text-ink-muted">
              {t.adminUsers.totalUsers}
            </span>
            <span className="font-headline text-title-lg lg:text-headline-md text-ink tabular-nums">
              {t.adminUsers.usersUnit(formatNumber(activeUsersCount))}
            </span>
          </div>
          <div className="rounded-lg bg-surface-card border border-line card-elevated p-gutter-md lg:p-gutter-lg flex flex-col gap-gutter-xs">
            <span className="font-label text-label-sm text-ink-muted">
              {t.adminUsers.activatedAccounts}
            </span>
            <span className="font-headline text-title-lg lg:text-headline-md text-brand tabular-nums">
              {t.adminUsers.accountsUnit(formatNumber(users.filter((u) => u.hasPassword).length))}
            </span>
          </div>
          <div className="hidden lg:flex rounded-lg bg-surface-card border border-line card-elevated p-gutter-lg flex-col gap-gutter-xs">
            <span className="font-label text-label-sm text-ink-muted">
              {t.adminUsers.registeredCustomers}
            </span>
            <span className="font-headline text-headline-md text-success tabular-nums">
              {t.adminUsers.accountsUnit(
                formatNumber(users.filter((u) => u.role === 'customer').length)
              )}
            </span>
          </div>
          <div className="hidden lg:flex rounded-lg bg-surface-card border border-line card-elevated p-gutter-lg flex-col gap-gutter-xs">
            <span className="font-label text-label-sm text-ink-muted">
              {t.adminUsers.opsTeam}
            </span>
            <span className="font-headline text-headline-md text-warning tabular-nums">
              {t.adminUsers.staffUnit(
                formatNumber(users.filter((u) => u.role !== 'customer').length)
              )}
            </span>
          </div>
        </section>

        {/* Role Filter Chips */}
        <div className="flex items-center gap-gutter-xs overflow-x-auto pb-gutter-xs">
          {[
            { key: 'all' as const, label: t.adminUsers.allRoles },
            { key: 'customer' as const, label: roleLabel('customer') },
            { key: 'admin' as const, label: roleLabel('admin') },
            { key: 'sales' as const, label: t.adminUsers.roleSalesShort },
            { key: 'dubai_agent' as const, label: roleLabel('dubai_agent') },
            { key: 'transport_operator' as const, label: t.adminUsers.roleTransportShort },
          ].map((f) => (
            <button
              key={f.key}
              type="button"
              onClick={() => setRoleFilter(f.key)}
              className={`rounded-full px-gutter-md py-gutter-xs font-label text-label-sm shrink-0 whitespace-nowrap transition-colors ${
                roleFilter === f.key
                  ? 'bg-cta text-on-cta'
                  : 'bg-surface-card border border-line text-ink-muted hover:border-accent'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>

        {visibleUsers.length === 0 ? (
          <EmptyState
            icon="group"
            title={t.adminUsers.emptyTitle}
            description={t.adminUsers.emptyDesc}
            actionLabel={t.adminUsers.emptyAction}
            onAction={() => setRoleFilter('all')}
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-gutter-md">
            {visibleUsers.map((u) => {
              const isSelf = u.id === authUser?.id;
              const displayName = localizeText(u.name);
              return (
                <article
                  key={u.id}
                  className="rounded-lg bg-surface-card border border-line card-elevated p-gutter-lg flex items-center justify-between gap-gutter-sm hover:border-accent transition-colors"
                >
                  <div className="flex items-center gap-gutter-sm min-w-0">
                    <UserAvatar src={u.avatarUrl} name={displayName} size="md" />
                    <div className="flex flex-col min-w-0 gap-gutter-xs">
                      <div className="flex items-center gap-gutter-xs min-w-0">
                        <span className="font-title text-title-md text-ink truncate">
                          {displayName}
                        </span>
                        {isSelf && (
                          <span className="font-label text-label-sm text-brand shrink-0">
                            · {t.common.you}
                          </span>
                        )}
                      </div>
                      <span className="bidi-ltr font-label text-label-sm text-ink-muted truncate text-start">
                        {u.email}
                      </span>
                      <span className="font-label text-label-sm text-ink-muted tabular-nums">
                        {u.hasPassword
                          ? t.adminUsers.activeAccount
                          : t.adminUsers.pendingActivation}{' '}
                        · <span className="bidi-ltr">{formatNumber(u.phone)}</span>
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-gutter-xs shrink-0">
                    <select
                      aria-label={t.adminUsers.changeRoleAria(displayName)}
                      value={u.role}
                      disabled={!isSuperAdmin || isSelf || isMutating}
                      onChange={(e) => {
                        const nextRole = e.target.value as UserRole;
                        void updateUserRole(u.id, nextRole, roleLabel(nextRole));
                      }}
                      className={`px-gutter-md py-gutter-xs rounded-full font-label text-label-sm shrink-0 focus:outline-none cursor-pointer disabled:opacity-60 ${
                        u.role === 'admin'
                          ? 'bg-cta text-on-cta border border-cta'
                          : u.role === 'customer'
                            ? 'bg-surface-elevated border border-line text-brand'
                            : 'bg-surface-elevated border border-line text-ink'
                      }`}
                    >
                      {ALL_USER_ROLES.map((k) => (
                        <option key={k} value={k} className="bg-surface-card text-ink">
                          {roleLabel(k)}
                        </option>
                      ))}
                    </select>
                    {isSuperAdmin && !isSelf && (
                      <button
                        type="button"
                        disabled={isMutating}
                        aria-label={t.adminUsers.deleteUserAria(displayName)}
                        onClick={() => void deleteUser(u.id)}
                        className="w-9 h-9 rounded-full bg-danger/12 text-danger hover:bg-danger hover:text-on-danger inline-flex items-center justify-center transition-colors disabled:opacity-50"
                      >
                        <MaterialIcon name="delete" className="text-body-md" />
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </main>

      <Modal
        open={showAddModal}
        onClose={closeAddModal}
        title={t.adminUsers.modalTitle}
        subtitle={t.adminUsers.modalSubtitle}
        icon="person_add"
      >
        <form onSubmit={handleCreate} className="flex flex-col gap-gutter-md">
          <label className="flex flex-col gap-gutter-xs">
            <span className="font-label text-label-sm text-ink-muted">
              {t.adminUsers.nameLabel} <span className="text-danger">*</span>
            </span>
            <input
              type="text"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                setFormError('');
              }}
              placeholder={t.adminUsers.namePlaceholder}
              className="w-full rounded-md bg-surface-subtle border border-line px-gutter-lg py-gutter-sm font-body text-body-md text-ink focus:border-accent focus:outline-none"
            />
          </label>

          <label className="flex flex-col gap-gutter-xs">
            <span className="font-label text-label-sm text-ink-muted">
              {t.adminUsers.emailLabel} <span className="text-danger">*</span>
            </span>
            <input
              type="email"
              dir="ltr"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                setFormError('');
              }}
              placeholder="name@company.ir"
              className="w-full rounded-md bg-surface-subtle border border-line px-gutter-lg py-gutter-sm font-body text-body-md text-ink text-left focus:border-accent focus:outline-none"
            />
          </label>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-sm">
            <label className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-sm text-ink-muted">
                {t.adminUsers.phoneLabel}
              </span>
              <input
                type="tel"
                dir="ltr"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="09123456789"
                className="w-full rounded-md bg-surface-subtle border border-line px-gutter-lg py-gutter-sm font-body text-body-md text-ink text-left tabular-nums focus:border-accent focus:outline-none"
              />
            </label>

            <label className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-sm text-ink-muted">
                {t.adminUsers.roleLabel}
              </span>
              <select
                value={role}
                onChange={(e) => setRole(e.target.value as UserRole)}
                className="w-full rounded-md bg-surface-subtle border border-line px-gutter-lg py-gutter-sm font-body text-body-md text-ink focus:border-accent focus:outline-none"
              >
                {ALL_USER_ROLES.map((r) => (
                  <option key={r} value={r}>
                    {roleLabel(r)}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <label className="flex flex-col gap-gutter-xs">
            <span className="font-label text-label-sm text-ink-muted">
              {t.adminUsers.initialPassLabel}
            </span>
            <input
              type="password"
              dir="ltr"
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                setFormError('');
              }}
              placeholder={t.adminUsers.initialPassPlaceholder}
              className="w-full rounded-md bg-surface-subtle border border-line px-gutter-lg py-gutter-sm font-body text-body-md text-ink text-left placeholder:text-start focus:border-accent focus:outline-none"
            />
          </label>

          <div className="flex flex-col gap-gutter-xs">
            <span className="font-label text-label-sm text-ink-muted">
              {t.adminUsers.chooseAvatar}
            </span>
            <div className="flex items-center gap-gutter-sm flex-wrap">
              {AVATAR_PRESETS.map((preset, idx) => {
                const active = avatarUrl === preset.url;
                const avatarName = t.cars.avatarPrefix(formatNumber(idx + 1));
                return (
                  <button
                    key={preset.url}
                    type="button"
                    onClick={() => setAvatarUrl(preset.url)}
                    aria-label={avatarName}
                    aria-pressed={active}
                    className={`rounded-full p-0.5 border-2 transition-colors ${
                      active ? 'border-accent' : 'border-transparent hover:border-line'
                    }`}
                  >
                    <UserAvatar src={preset.url} name={avatarName} size="md" />
                  </button>
                );
              })}
              <button
                type="button"
                onClick={() => setAvatarUrl('')}
                aria-pressed={avatarUrl === ''}
                className={`rounded-full px-gutter-md py-gutter-xs font-label text-label-sm border transition-colors ${
                  avatarUrl === ''
                    ? 'bg-cta text-on-cta border-cta'
                    : 'bg-surface-subtle border-line text-ink-muted hover:border-accent'
                }`}
              >
                {t.adminUsers.noAvatar}
              </button>
            </div>
          </div>

          {formError && (
            <div
              role="alert"
              className="rounded-md bg-danger/10 border border-danger/30 px-gutter-md py-gutter-xs font-label text-label-sm text-danger"
            >
              {formError}
            </div>
          )}

          <div className="flex items-center gap-gutter-sm pt-gutter-xs">
            <button
              type="submit"
              disabled={isMutating}
              className="flex-1 rounded-full bg-cta text-on-cta py-gutter-sm px-gutter-lg font-label text-label-sm hover:opacity-90 transition-opacity disabled:opacity-60"
            >
              {isMutating ? t.common.submitting : t.adminUsers.submitBtn}
            </button>
            <button
              type="button"
              onClick={closeAddModal}
              className="rounded-full bg-surface-elevated border border-line text-ink py-gutter-sm px-gutter-lg font-label text-label-sm hover:border-accent transition-colors"
            >
              {t.common.cancel}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
