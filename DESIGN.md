# Design direction

Written by the agent at the project owner's request ("plain, corporate internal tool"). Agent-written direction tends toward default taste, so the owner should review it.

Dial: ENERGY 1 / RHYTHM 1 / MOTION 1

Design Read: an internal IT support tool for requesters and support staff, in a plain office-software style, dial ENERGY 1 / RHYTHM 1 / MOTION 1.

## Identity

- Product name: IT Support Desk, set as text in the header. No logo was supplied.
- Personality: calm, legible, quick to scan. Staff read the ticket queue many times a day, so the queue and the SLA state are the focal points.

## Palette

| Token | Value | Use |
|---|---|---|
| ink | #1C2321 | body text |
| muted | #4D5652 | secondary text, labels |
| paper | #F6F5F1 | page background |
| surface | #FFFFFF | panels, tables, forms |
| line | #CFCDC5 | borders and dividers |
| accent | #0B5C52 | primary buttons, links, focus ring |
| danger | #A3261B | SLA breached, errors |
| warning | #7A4A00 | SLA at risk |
| ok | #2F6B2F | SLA met |

The accent is a dark green-teal chosen so primary actions stand apart from the red and amber SLA states. Every state colour is paired with a text label.

## Typography

- System UI stack: an internal tool should load instantly and look native on staff machines, with no font download.
- Monospace only for ticket references (T-0001) so the numbers line up in the queue.

## Layout

- Light theme only. The owner asked for nothing beyond the proposal, so no theme switch.
- Radius 4px on controls and panels; no shadows except the open mobile menu.
- One spacing scale: 4, 8, 12, 16, 24, 32.
- Below 720px the nav collapses behind a labelled Menu button and tables reflow into stacked rows.

## Motion

Hover and focus states only.
