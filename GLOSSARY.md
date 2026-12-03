# WEG Manager

The language of a plugin that helps one advisory-board member of German condominium owner associations keep track of open matters. Product documents and the UI are German; code and the file contract are English. Each entry gives the English term used in code and the German term it stands for.

## Language

**Community** (German: Gemeinschaft):
One association the board member works for, such as a WEG or its underground car park. Every other record belongs to exactly one community.
_Avoid_: WEG (one kind of community), association, property, tenant

**Short code** (German: Kürzel):
The two to five characters that name a community wherever its full name does not fit. It is unique. It can be changed later; references use the record's id, never the short code (K-20, PBI-78).
_Avoid_: abbreviation, slug, key, id

**Kind** (German: Art):
What sort of community it is, in the user's own words, such as WEG, Tiefgarage or Viertel (offered as suggestions, never a closed list). It implies no legal form and no powers.
_Avoid_: type, category, legal form

**Unit label** (German: Einheitenbezeichnung):
What a community calls the things its owners own, such as Einheiten or Stellplätze.
_Avoid_: unit type, unit name

**Colour** (German: Farbe):
The colour that marks a community beside its short code, one of a fixed palette and different for each community. It never carries meaning alone: the short code is always shown with it.
_Avoid_: theme, accent

**Community switch** (German: Gemeinschaftswechsel):
The control in the app frame that shows the community selection and changes it, for every open view.
_Avoid_: filter, picker, dropdown

**Community selection** (German: Gemeinschaftskontext):
The community the user is working in right now. It is visible before any editing or output.
_Avoid_: filter, context, tenant, current community

**Record**:
One thing the product keeps, such as a community, stored as one note.
_Avoid_: entity, object, document, entry

**Note** (German: Notiz):
A Markdown file in the vault. A note that carries a record is the record's only store.
_Avoid_: file, page, document

**File contract** (German: Dateivertrag):
The documented form of the notes of one record type: its fields, their meaning and its version. People and agents may create and change notes by it without the plugin.
_Avoid_: schema (the version marker inside a note), format, data model

**File contract bundle** (German: Dateivertragspaket):
A locally saved ZIP of the published file contracts and a guide to reading and editing vault notes.

**Issue**:
A named reason why a note or a value breaks its file contract or a rule. An issue is shown to the user and never repaired silently.
_Avoid_: error, warning, violation, problem

**Unsaved input** (German: nicht gespeicherte Eingaben):
What the user typed or chose in a record's form since it opened and has not saved. Closing the form asks before it is discarded.
_Avoid_: draft (a stored copy, which does not exist yet), dirty data

**Reference** (German: Verweis):
A field of a record that names another record by its `id`, such as a contact's communities. A reference whose target no note carries is shown with an issue and kept as it is.
_Avoid_: link, relation, foreign key, wikilink (a link in a note's text)

**Today** (German: heute):
The user's local calendar day, from the clock of the machine the plugin runs on, which changes at local midnight. Values such as "overdue" are derived from it.
_Avoid_: now, date, current date, timestamp

**Read-only** (German: schreibgeschützt):
A note the plugin shows but never writes, because a write could damage it: it comes from a newer version, or its identity is missing, broken or shared.
_Avoid_: locked, disabled, invalid

**Conflict** (German: Konflikt):
A field that the user changed in a form and someone else changed in the note meanwhile, to another value. Nothing is saved until the user chooses which value applies.
_Avoid_: collision, clash, merge error

**Setup** (German: Einrichtung):
The guided steps on the first start in a vault without a community, ending with the communities written as notes. Whether setup is needed follows from the vault, never from a stored flag.
_Avoid_: onboarding (the whole path), wizard (the UI pattern), installation (happens in Obsidian)

**First steps** (German: Erste Schritte):
The card on the overview that lists the next things to do after setup. Each step counts as done when the vault shows it, not when the user ticks it.
_Avoid_: checklist, to-do, task (a task is a record)

**Contextual hint** (German: Hinweis im Kontext):
A single note shown beside an element the first time the user works in an area, closed with one click and remembered per device. Hints never chain, never block and never write notes. There is no tour.
_Avoid_: tour, tutorial, coach mark, tooltip (a tooltip shows on hover every time)

**Matter** (German: Vorgang):
One thing the board member follows up until it has one checkable result: a promise, a deadline, a question or a task. It belongs to exactly one community, has a number that runs across all communities and is never deleted. Routes say `vorgang`, command ids and code say `matter`.
_Avoid_: point, item, ticket, issue (an issue is a broken note), task (a to-do is the board member's own step)

**Matter number** (German: Vorgangsnummer):
The readable number of a matter, one sequence across all communities, shown with the community's short code ("AW 041"). A new matter gets the highest number in the vault plus one; two matters with the same number (after a sync) are an issue. The number is never the identity: references use the matter's id.
_Avoid_: id, reference number, ticket number

**Matter kind** (German: Vorgangsart):
What kind of matter it is, from a closed list: `manager_promise` (Zusage Verwaltung), `third_party_promise` (Zusage Dritter), `board_deadline` (Frist Beirat), `legal_deadline` (Frist gesetzlich), `question` (Frage), `board_task` (Aufgabe Beirat).
_Avoid_: type, category

**Matter status** (German: Bearbeitungsstand):
Where a matter stands: `open` (offen), `unclear` (ungeklärt), `done` (erledigt), `obsolete` (hinfällig). "Not kept" (nicht eingehalten) is no status but a rating of the board's own.
_Avoid_: state, phase, rating

**Topic** (German: Thema):
A short word or phrase that groups matters, such as "Beleuchtung". It bundles matters without tying their status together.
_Avoid_: tag, category, subject

**Outcome** (German: Zusage, erwartetes Ergebnis):
The one result a matter is done with, in one sentence.
_Avoid_: promise (in code), goal, deliverable

**Next step** (German: nächster Schritt):
The concrete next action on a matter.
_Avoid_: todo (a to-do is the board member's own step), action item

**Source** (German: Quelle):
Where a matter comes from, in short: a mail, minutes, a meeting, a talk. `unknown` is allowed and shown as a source gap, so capturing never blocks.
_Avoid_: origin (that is how a matter came about: import, split, merge), reference

**Check mark** (German: Prüfvermerk):
A hint the plugin computes and never stores: `overdue` (überfällig) when an open or unclear matter's due date has passed, `ask_for_date` (Termin erfragen) when an open matter has no due date.
_Avoid_: flag, warning, rating

**Due kind** (German: Art des Termins):
What a due date is: `promise` (Zusage), `contractual` (vertraglich), `formal_deadline` (formelle Frist), `requested_reply` (gewünschte Antwort). With `due_source` (who gave it, where) and `due_checked` (`confirmed`, `proposed`, `unknown`).
_Avoid_: deadline type, priority

**Business time zone** (German: Zeitzone Europe/Berlin):
The zone "today" and "overdue" are counted in: Europe/Berlin, wherever the device is (PBI-09).
_Avoid_: local time, device time

**Follow-up date** (German: Wiedervorlage):
The board member's own date to look at a matter again. It never changes the due date.
_Avoid_: reminder, due date, deadline

**History entry** (German: Verlaufseintrag):
One dated line of a matter's history, in the section "Verlauf" of its note: what happened, when (or that the day is unknown), by whom, from which source and when it was recorded. Entries are only ever appended.
_Avoid_: event (host and vault events keep that name), log line, comment

**Status change** (German: Statuswechsel):
A change of a matter's status with its reason, written as the new status and a history entry of kind `status_change` in one step. Closing a matter needs a source too.
_Avoid_: transition, state change

**Split** (German: Aufteilung):
Turning a collective matter into two or more matters, its parts, each with its own outcome, due date or clarification, responsible and next step. The source becomes obsolete with `split_into_ids`; each part carries `split_from_id`.
_Avoid_: divide, fork

**Duplicate** (German: Dublette):
A matter that records the same expected outcome as another matter of the same community.
_Avoid_: copy, clone

**Merge** (German: Zusammenführung):
Closing a duplicate into its target: the target takes the values the person chose and `merged_from_ids`, the duplicate becomes obsolete with `merged_into_id`. Each history stays in its own note.
_Avoid_: combine, join

**To-do** (German: To-do):
The board's own next step, a note of its own: one community, a matter optional, open, waiting (with a reason and a follow-up date), done or dropped (with a reason). Doing it never fulfils anyone else's promise.
_Avoid_: task (a matter of kind `board_task` is a matter), action item

**Clarification list** (German: Klärungsliste):
The open and unclear matters that no open or waiting to-do carries forward; computed, never stored.
_Avoid_: backlog, inbox

**Source** (German: Quelle):
One capture of a mail, letter, portal message, conversation, meeting or document, with its origin, for one community and the matters it backs: a note of its own whose body is the message text and which refers to its originals.
_Avoid_: attachment, evidence, document (a document is one original file)

**Source capture** (German: Quellenerfassung):
A submitted source with its selected originals. The plugin can resume the same capture within one session from the files and note it already saved.

**Original** (German: Original, Originaldatei):
A file a source refers to, filed unchanged in the community's sources folder; a new version never overwrites an earlier one.
_Avoid_: attachment, upload

**Week** (German: Woche):
The board member's weekly work, from the day the setting "start of the week" names; its view holds the briefing, later the decisions.
_Avoid_: sprint, period

**Weekly briefing** (German: Wochenlage):
At most seven sentences about what is overdue, acute, due soon, without a date, open, unclear or new, each naming its records, computed from the vault when the week view opens, never by a background run.
_Avoid_: report, digest, summary

**Week note** (German: Wochennotiz):
The note `weg-manager.week/v1` of one week, named by its first day, whose body is the briefing as the board member edited it.
_Avoid_: journal, log

**Handover** (German: Übergabe):
A confirmed record with up to three focus items and context for resuming the board’s work.

**Handover focus item** (German: Schwerpunkt der Übergabe):
A short description of follow-up work for one community, optionally linked to a matter in that community.

**Coverage** (German: Grundlage, Quellenabdeckung):
What a briefing rests on: when it was computed, the sources taken into account, the unchecked ones and the known gaps (DF-08).
_Avoid_: completeness

**Decision selection** (German: Entscheidungsauswahl):
The decisions the week puts forward: the urgent ones (overdue, or due by the acute deadline or the week's end) on top of the budget, all shown, and at most the budget of regular ones over every community, by due date, then by the age of the promise; computed, never stored.
_Avoid_: queue, backlog (that is what is not chosen)

**Decision card** (German: Entscheidungskarte):
A note that prepares the board member's decision on how to proceed. It holds the question, context, options and their consequences, the recommendation draft and the sources that back the context or recommendation.
_Avoid_: resolution, vote, decision selection (that is the computed weekly list)

**Option** (German: Option):
A possible next course of action and its consequences on a decision card. Its slot identifies it across edits.
_Avoid_: alternative count, choice (that is the decision made)

**Recommendation draft** (German: Empfehlungsentwurf):
Editable text proposing a next step on a decision card, sometimes prefilled from the matter's next step.
_Avoid_: decision, resolution draft, resolution evidence

**Decision** (German: persönliche Vorgehensentscheidung, Entscheidung):
The board member's choice of how to proceed on a decision card.
_Avoid_: resolution, recommendation

**Context note** (German: Kontextnotiz):
Optional text that the board member confirms with the chosen option to record their intent.

**Review date** (German: Prüfzeitpunkt):
The local calendar day when a deferred decision card becomes eligible for the weekly decision selection again.

**Deferral** (German: Vertagen):
Keeping a decision card open for review on a future day while the related matters keep their current status.

**Reopen** (German: Wieder öffnen):
Returning a confirmed decision card to an open status so that the board member can explicitly confirm a revised choice.

**Decision follow-up** (German: Folgearbeit aus einer Entscheidung):
A board to-do and, if explicitly requested, a message draft based on a confirmed choice. It refers to the version of the decision that produced it.

**Message draft** (German: Nachrichtenentwurf):
An editable proposed message for an explicitly selected recipient of the decision card's community, stored as its own note.

**Message bundle** (German: Sammelentwurf):
A separate draft note for selected individual message drafts of one community and recipient, under a board-defined occasion.

**Outbox** (German: Postausgang):
The view for selecting, reviewing, saving and copying message bundles.

**Owner information** (German: Eigentümerinformation):
A single draft for the owners of one community, with a German and English version and one common review basis. The board chooses the recipients when handling the message outside the plugin.

**Review basis** (German: Prüfgrundlage):
The facts, deadlines and planned actions shared by both versions of an owner information draft.

**Language review** (German: Prüfung einer Sprachfassung):
An explicit human check of one version against the common basis and the other version. Its proof belongs to the exact saved state of both texts, their basis and attachments.

**Dispatch** (German: tatsächlicher Versand):
A human sending a specific message outside the plugin, with its actual sent edition, recipients, channel and date.

**Dispatch record** (German: Versandbeleg):
The append-only note of one explicitly confirmed dispatch. It carries a snapshot of the sent text and links to its draft and matters.

**Dispatch correction** (German: Korrekturvermerk):
A separate remark linked to a dispatch record to correct the local documentation.

**Resend** (German: erneuter tatsächlicher Versand):
A distinct dispatch explicitly recorded with a link to the earlier dispatch.

**Escalation step** (German: Eskalationsstufe):
One step in reviewing a management promise. The first three can be sent. The fourth is an internal suggestion to earmark the matter for a report or owners’ meeting.

**Escalation assignment** (German: Stufenzuordnung):
The board’s explicit classification of one dispatch for one matter. It can include the reply date communicated in that dispatch.

**Escalation approval** (German: Eskalationsfreigabe):
The board’s internal approval of a reviewed escalation step for one matter. A weekly approval may be made in a batch for one community. An acute approval has its own reason.

**Escalation pause** (German: Eskalationspause):
A deliberate deferral of escalation review for one matter, with a reason and a resumption date.

**Reaction** (German: Reaktion):
An incoming acknowledgement, reply, accepted new date, partial delivery or confirmed fulfilment recorded against one matter.

**Partial delivery** (German: Teillieferung):
Evidence of the part delivered, with the work that remains open.

**Overview** (German: Lage):
A short check of recent history, dates through the next planned working day, and open source reviews.

**Urgency** (German: Dringlichkeit):
A reason to highlight a matter in Overview, derived from its due date or explicitly assessed by the board.

**Portal review** (German: Prüfung eines Portaleingangs):
The board’s explicit confirmation that it has checked one captured portal source.

**Classification** (German: Einstufung):
The board’s designation of a source text or original as factual information, an internal assessment or private material.

**Disclosure review** (German: Prüfung für die Weitergabe):
The board’s explicit check of a specific version of a source text or original before it can be included in an external handoff.

**Quarterly overview** (German: Quartalsüberblick):
A bilingual Markdown report of explicitly selected, reviewed facts for the owners of one community in one calendar quarter.

**Assembly template** (German: Versammlungsvorlage):
A board-internal Markdown draft that brings selected decision cards and their evidence together for discussion.

**Agenda item** (German: Tagesordnungspunkt):
A topic in the assembly template with its context, options, recommendation and evidence.

**Reviewed output** (German: Geprüfter Ausgabestand):
The saved text and selected attachments reviewed for one recipient context, one community and one date.

**Output section** (German: Ausgabeabschnitt):
A factual field or source-text paragraph explicitly selected for a reviewed output.

**Handoff package** (German: Übergabepaket):
A ZIP containing the reviewed readable status text and its explicitly selected originals for one recipient context.

**Private content removal** (German: Kontrollierte Entfernung privater Inhalte):
The board’s explicit removal of selected private text or one linked original, with a preview of affected references and a minimal record of the decision.

**Retention decision** (German: Aufbewahrungsentscheidung):
The board’s documented choice to keep or remove a selected item for a stated reason category.

**Board profile** (German: Beiratsprofil):
The board member's name, role and German and English closings for a community. A bundle saves a snapshot of these details.

**Attachment** (German: Anlage):
An original file explicitly selected for a bundle from a source of one of its matters.

**Withdraw** (German: Entscheidung zurücknehmen):
Explicitly retracting the recorded choice on a card, which makes its prior follow-up superseded.

**Decision revision** (German: Bestätigungsstand):
The recorded confirmation of a decision card. Follow-up refers to this confirmation through its timestamp.

**Resolution draft** (German: Beschlussentwurf):
Proposed wording for a possible resolution by the community.
_Avoid_: resolution evidence, decision

**Resolution evidence** (German: Beschlussnachweis):
A source documenting an existing community resolution.
_Avoid_: resolution draft, recommendation

**Backlog** (German: Rückstand):
The regular candidates of the week that the budget leaves out; they stay visible.
_Avoid_: overflow (urgent ones are no overflow), archive

**Correction** (German: Korrektur):
A history entry that corrects an earlier one (`corrects`); the earlier one stays and is shown as corrected.
_Avoid_: edit, amendment

**Contact** (German: Kontakt):
A person or a company the board member deals with, kept as one note of type `contact` in the folder `Kontakte`. A contact has a role in one or more communities; the role gives it no authority.
_Avoid_: addressee, stakeholder, user, person (a person is one kind of contact)

**Contact kind** (German: Art des Kontakts):
Whether a contact is a `person` or a `company`. A person may belong to a company (`organization_id`); the company shows its people.
_Avoid_: type (the note type is `contact`), organisation (in code only `organization_id`)

**Role** (German: Rolle):
What a contact is in one community, from a closed list: `board` (Beirat), `deputy` (Vertretung), `owner` (Eigentümer), `manager` (Verwaltung), `other_board` (Beirat andere Gemeinschaft), `third_party` (Dritte), `agent` (Agent). A contact has at most one role per community, stored as `<community id>:<role>` in the list `roles`.
_Avoid_: function, position, permission

**Private contact** (German: private Person):
A contact marked `private: true`, such as an owner. The plugin never copies anything from a private contact into drafts, cards, reports or anything shared, and an agent never gets it as context. An owner role makes a contact private.
_Avoid_: personal, confidential, hidden

**Inactive contact** (German: nicht mehr verwendet):
A contact marked `inactive: true`. It is never deleted, so older matters and messages still show who it was; lists hide it unless asked to show it.
_Avoid_: archived, deleted, disabled

**Settings section** (German: Bereich der Einstellungen):
One area of the plugin's settings screen, such as the communities or the data issues, contributed by one module and reached through the screen's own navigation. Its id (`communities`, `data-issues`) is the `section` of the settings route.
_Avoid_: tab, page, panel, category

**Data issues** (German: Datenprobleme):
The settings section that lists the notes the plugin cannot read or assign to a record type, each with its issue and a way to open it in Obsidian. A record with an issue of its own stays in its module's section.
_Avoid_: data problems, errors, broken notes

**Tracer slice** (German: Durchstich):
The first record type built through every layer, to prove the path that all later types take.
_Avoid_: walking skeleton, demo, prototype

**Workspace backup** (German: Arbeitsbereichssicherung):
A local ZIP of the raw files in the workspace, including managed records and their linked originals.

**Workspace restore** (German: Arbeitsbereich wiederherstellen):
The confirmed restoration of a verified workspace backup into a fresh vault. Restored files keep their original vault paths and bytes. A repeated restore can continue from byte-identical files already present.

**Period analysis** (German: Zeitraumauswertung):
An internal analysis of dated events for one community through a chosen cutoff.

**Event pair** (German: Ereignispaar):
Two linked history events whose occurrence dates define a duration in calendar days.

**Lead time** (German: Durchlaufzeit):
The duration from the documented offer to the documented resolution.

**Product feedback** (German: Produktfeedback):
A locally recorded product observation, its expectation, impact and later reassessments.

**Reassessment** (German: Erneute Beurteilung):
A review of the same observation in a later product version.

**Offer** (German: Angebot):
A documented proposal from a third-party contact for the work in one matter.

**Offer revision** (German: Angebotsfassung):
A separately recorded version of an offer with its own source and a reference to its predecessor when revised.

**Scope version** (German: Leistungsstand):
The identified version of the requested work that an offer covers.

**Offer preference** (German: Angebotspräferenz):
The board's reasoned internal preference for a specific offer revision in one matter.

**Cost posting** (German: Kostenbuchung):
A documented community expense. Each invoice revision records the total, credits already included and the payable amount stated on its source document.

**Bank transaction** (German: Kontobewegung):
A community account movement. A manual payment records the reported status, evidence and its assignment to a specific invoice basis.

**Documented balance** (German: Dokumentierter Rechnungsrest):
The stated payable amount less payments explicitly confirmed as additional and reported paid. An unresolved assignment leaves the balance unknown.

**Google connection** (German: Google-Verbindung):
The Google account authorised for selected services in one vault and plugin session.

**Google transfer attempt** (German: Google-Übertragungsversuch):
A reviewed external action with a local record of its transmission and known outcome.

**Calendar snapshot** (German: Kalendermomentaufnahme):
A local ICS export of one deliberately selected date from a matter or to-do. Its event identifier is stable for that record and date kind.

## Not yet named

The domain model follows the WCS data dictionary (K-20); its German terms and fields are in `docs/entities/00 - Fachliches Domänenmodell.md`. Verlaufseintrag, Eskalation, Entscheidungskarte, Übergabe, Prüfvermerk, Person und Rolle, Thema, Termin and the other entities in `docs/entities/` get their English term here when their slice is planned. The keys in the entity notes are proposals until then. Host and vault events keep the name event; they are not the domain's Verlaufseintrag.
