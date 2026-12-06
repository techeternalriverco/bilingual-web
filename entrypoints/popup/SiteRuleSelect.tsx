import { SavedStatus, useSavedStatus } from '@/components/SavedStatus';
import { messages } from '@/utils/messages';
import { SITE_RULE_CHOICES, type SiteRuleChoice, saveSiteRule } from '@/utils/settings';

/** The rule for the open page's hostname; a change takes effect from the next page load. */
export function SiteRuleSelect({
  hostname,
  savedRule,
}: {
  hostname: string;
  savedRule: SiteRuleChoice;
}) {
  const feedback = useSavedStatus();
  return (
    <div className="setting-row">
      <label htmlFor="site-rule">
        <span>{messages.thisSiteLabel}</span> <strong>{hostname}</strong>
      </label>
      <select
        id="site-rule"
        value={savedRule}
        onChange={(event) =>
          void feedback.save(() => saveSiteRule(hostname, event.target.value as SiteRuleChoice))
        }
      >
        {SITE_RULE_CHOICES.map((choice) => (
          <option key={choice} value={choice}>
            {messages.siteRuleNames[choice]}
          </option>
        ))}
      </select>
      <SavedStatus state={feedback.state} />
    </div>
  );
}
