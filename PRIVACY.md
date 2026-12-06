# Tripwire privacy policy

Last updated: 6 December 2026

Tripwire is a free Atlassian Forge app for Confluence and Jira. This policy explains what it stores and where.

## What Tripwire stores
- **Decisions you record:** the title, the owner's Atlassian account ID, the decision date, the assumptions you add, their observed values, and a history of changes and notes people write when responding.
- **Links between Jira issues and decisions**, so the Jira panel can show which decisions depend on an issue.
- **Small app records:** which Revisit work items Tripwire created, where the hourly check stopped, and what the demo-data loader created.

## Where it is stored
Everything stays inside your Atlassian site:
- decisions are stored as Confluence page properties and labels;
- links are stored as Jira issue properties;
- app records are kept in Atlassian Forge storage.

Tripwire runs entirely on Atlassian's Forge platform ("Runs on Atlassian"). It sends **no data outside Atlassian**: no external servers, analytics, advertising or third-party AI services. The Rovo agent uses Atlassian's own Rovo service.

## Who can see it
Tripwire follows your existing Confluence and Jira permissions:
- people only see decisions on pages they can view;
- only people who can edit a page can change its decision.

## Retention and deletion
- Data stays as long as the page or issue it belongs to exists.
- Deleting a page deletes its decision.
- Uninstalling the app removes Forge storage; page and issue properties follow Atlassian's standard handling.
- "Remove demo data" moves the demo pages and the demo Jira project to the trash.

## Contact
Questions or requests: open an issue at https://github.com/sohaibzahid197/tripwire/issues
