"use client";
import { useScopedResource } from "@/features/connections/useScopedResource";
import { useLanguage } from "@/features/studio/Language";

export function InternalInvitation({
  accountId,
  target,
  primary,
}: {
  accountId: string;
  target: string;
  primary: boolean;
}) {
  const { ar, t } = useLanguage();
  const { value, busy, error, update } = useScopedResource<{
    id: string | null;
    mine: boolean;
    active: boolean;
    expires?: number;
  }>(
    accountId,
    "/api/admin/staff-invitations?target=" + encodeURIComponent(target),
  );
  const withdraw = value?.mine && value.active;
  return (
    <details className="card">
      <summary>
        {ar ? "الدعوة الداخلية للإدارة" : "Internal administrator invitation"}
      </summary>
      <p>
        {ar
          ? "يرشّح مسؤول آخر حسابًا موثّقًا. يقبل المرشّح الدعوة من الإعدادات خلال 48 ساعة، ثم يراجع المسؤول الرئيسي الطلب بعد إعداد المصادقة. لا يُرسل بريد ولا تُمنح صلاحيات عند الترشيح."
          : "A second administrator nominates a verified account. The candidate accepts in Settings within 48 hours. The primary administrator reviews the request after authenticator setup. Nominations grant no permissions and send no email."}
      </p>
      {error ? (
        <p role="alert">
          {t(error)}{" "}
          <button
            className="btn ghost"
            type="button"
            onClick={() => void update()}
          >
            {ar ? "تحديث" : "Refresh"}
          </button>
        </p>
      ) : !value ? (
        <p role="status">{ar ? "جارٍ التحميل…" : "Loading…"}</p>
      ) : (
        <>
          <p role="status">
            {value.active && value.expires
              ? (ar ? "تنتهي الدعوة في " : "Invitation expires ") +
                new Date(value.expires).toLocaleString(ar ? "ar" : undefined)
              : ar
                ? "لا توجد دعوة نشطة."
                : "No active invitation."}
          </p>
          {!primary && (!value.active || value.mine) && (
            <button
              className="btn secondary"
              disabled={busy}
              type="button"
              onClick={() => {
                if (
                  confirm(
                    withdraw
                      ? ar
                        ? "سحب الترشيح والطلب المعلّق؟"
                        : "Withdraw this nomination and any pending review?"
                      : ar
                        ? "ترشيح هذا الحساب للإدارة؟"
                        : "Nominate this account for administrator access?",
                  )
                )
                  void update({
                    action: withdraw ? "withdraw" : "nominate",
                    expected: value.id,
                  });
              }}
            >
              {withdraw
                ? ar
                  ? "سحب الترشيح"
                  : "Withdraw nomination"
                : ar
                  ? "ترشيح للإدارة"
                  : "Nominate administrator"}
            </button>
          )}
        </>
      )}
    </details>
  );
}
