---
id: research-basis
title: Scientific Research Basis & Evidence Policy
purpose: Record the peer-reviewed evidence behind Life OS learning and memory features, plus the temporary-pause UX policy for in-app research notes.
type: explanation
status: active
owner: product
audience: [user, developer, agent, maintainer]
authoritative_for: [research-basis]
source_of_truth: true
---

# Scientific Research Basis & Evidence Policy

Life OS grounds its core learning, memory, and recall mechanics in peer-reviewed cognitive science. Whenever a feature asks users to invest effort (creating spatial anchors, writing vivid sensory cues, recalling before revealing, or spacing reviews), the UI briefly explains **why** it works and links to the underlying research paper.

## Product rule: pause temporarily, never disable permanently

Users can temporarily pause in-app research notes from **Settings → Preferences → Research notes** for a bounded window (**1 day**, **7 days**, or **30 days**), and can resume them at any time. There is intentionally no permanent "off" toggle so the scientific rationale behind each practice remains accessible over time.

- **Domain module:** `js/domain/science-notes.js` (`SCIENCE_PAPERS`, `computeSciencePauseUntil`, `areScienceNotesVisible`, `MAX_SCIENCE_PAUSE_DAYS = 30`).
- **UI helper:** `js/ui/kit/science-note.js` (`scienceNote(key, { label, compact })`).
- **State field:** `state.settings.scienceNotesPausedUntil` (`YYYY-MM-DD` ISO date or `null`).

## Cited peer-reviewed papers (Memory Palace)

| Feature in Life OS | Mechanism | Citation | Link |
|---|---|---|---|
| **Room Map & walking route** | Spatial Method of Loci training reorganizes functional brain networks and improves recall | Dresler et al. (2017). *Mnemonic Training Reshapes Brain Networks to Support Superior Memory.* **Neuron**, 93(5), 1227–1235.e6. | [PubMed](https://pubmed.ncbi.nlm.nih.gov/28279356/) |
| **Reveal-before-rating Recall cards** | Retrieval practice (testing effect) produces stronger long-term retention than passive re-reading | Roediger & Karpicke (2006). *Test-Enhanced Learning: Taking Memory Tests Improves Long-Term Retention.* **Psychological Science**, 17(3), 249–255. | [PubMed](https://pubmed.ncbi.nlm.nih.gov/16507066/) |
| **SM-2 expanding review intervals** | Distributed/spaced practice outperforms massed cramming across verbal recall tasks | Cepeda et al. (2006). *Distributed Practice in Verbal Recall Tasks: A Review and Quantitative Synthesis.* **Psychological Bulletin**, 132(3), 354–380. | [PubMed](https://pubmed.ncbi.nlm.nih.gov/16719566/) |
| **Sensory & visual anchor cues** | Dual coding encodes both verbal and visual traces, creating more retrieval paths | Paivio (1991). *Dual Coding Theory: Retrospect and Current Status.* **Canadian Journal of Psychology**, 45(3), 255–287. | [PMC review](https://pmc.ncbi.nlm.nih.gov/articles/PMC5366277/) |
| **Action-oriented cue prompts** | Distinctive, interactive scene imagery resists interference and aids cue access | McDaniel & Einstein (1986). *Bizarre Imagery as an Effective Memory Aid.* **J. Exp. Psychol.: Learn. Mem. Cogn.** | [PMC review](https://pmc.ncbi.nlm.nih.gov/articles/PMC7490521/) |

## Additional cited peer-reviewed papers (cross-feature Phase 2 registry)

These papers are registered in `js/domain/science-notes.js` and resolved via `resolveResearchContext(key, { locale })` with automatic global fallback when verified local studies are unavailable:

| Domain | Mechanism | Citation | Link |
|---|---|---|---|
| **Habits & Tasks** | Specific if–then implementation intentions linking cue (when/where) to action | Gollwitzer (1999). *Implementation Intentions: Strong Effects of Simple Plans.* **American Psychologist**, 54(7), 493–503. | [PMC review](https://pmc.ncbi.nlm.nih.gov/articles/PMC13352204/) |
| **Habits** | Consistent-context repetition builds automaticity; one missed day does not derail formation | Lally et al. (2010). *How Are Habits Formed: Modelling Habit Formation in the Real World.* **European Journal of Social Psychology**, 40(6), 998–1009. | [University of Surrey](https://openresearch.surrey.ac.uk/esploro/outputs/journalArticle/How-are-habits-formed-Modelling-habit/99783513802346) |
| **Goals** | Specific, challenging goals paired with feedback outperform vague goals | Locke & Latham (2002). *Building a Practically Useful Theory of Goal Setting and Task Motivation.* **American Psychologist**, 57(9), 705–717. | [PubMed](https://pubmed.ncbi.nlm.nih.gov/12237980/) |
| **Focus & Breaks** | Brief mental breaks reactivate task goals and preempt vigilance drop-offs | Ariga & Lleras (2011). *Brief and Rare Mental Breaks Keep You Focused.* **Cognition**, 118(3), 439–443. | [PubMed](https://pubmed.ncbi.nlm.nih.gov/21211793/) |
| **Sleep** | Offline neural reprocessing during sleep consolidates newly learned memories | Walker & Stickgold (2004). *Sleep-Dependent Learning and Memory Consolidation.* **Neuron**, 44(1), 121–133. | [PubMed](https://pubmed.ncbi.nlm.nih.gov/15450165/) |
| **Reflections** | Expressive writing helps organize stressful experiences into coherent words | Pennebaker & Beall (1986). *Effects of Expressive Writing on Psychological and Physical Health.* | [PMC review](https://pmc.ncbi.nlm.nih.gov/articles/PMC3830620/) |

## Verified locale-specific studies (`BD` / `bn-BD`)

Registered under `LOCALE_SCIENCE_NOTES` in `js/domain/science-notes.js` so `resolveResearchContext()` returns `scope: "local"` (`Local research`) automatically for users in Bangladesh:

| Domain | Sample & finding | Link |
|---|---|---|
| **Sleep** | Chattogram, Bangladesh university students (`n = 1,000`): 49.6% classified as poor sleepers (`PSQI > 5`), significantly linked to sleep hygiene and academic stressors. | [PMC13143870](https://pmc.ncbi.nlm.nih.gov/articles/PMC13143870/) |
| **Habits** | Adults in Dhaka, Chattogram, and Gazipur (`n = 400`): anxiety and stress were significantly associated with perceived barriers to maintaining physical activity habits. | [PMC10238517](https://pmc.ncbi.nlm.nih.gov/articles/PMC10238517/) |

## Maintenance rules

- Only cite papers that have been verified against PubMed, PMC, or an official DOI landing page.
- Keep in-app explanations to 1–2 plain-English sentences so they clarify intent without cluttering primary tasks.
- Add new feature-area citations here when extending science notes to other Life OS systems.
