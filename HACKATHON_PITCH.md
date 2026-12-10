# TRACEBACK AI — Hackathon Presentation Kit (PROMPT WARS)

## Concise Project Description
**TRACEBACK AI** (*Every lost item has a way back home*) is an AI-powered Lost & Found Investigation and Recovery Platform built for campuses and public institutions. Instead of blindly matching keywords and exposing private item details, TRACEBACK AI deploys four specialized agents—**Detective**, **Matchmaker**, **Guardian**, and **Recovery**—to enforce a **Proof-of-Ownership Protocol** before coordinating a supervised handover.

---

## Core Message
> **"Traditional lost-and-found platforms match objects. TRACEBACK AI investigates ownership and coordinates recovery."**

---

## Feature Summary
1. **Multimodal Detective Agent:** Analyzes uploaded item photos and descriptions via OpenRouter (primary) / Google Gemini (fallback) to extract structured attributes without inventing unseen traits.
2. **Transparent Matchmaker Agent:** Ranks lost-and-found pairs using configurable weighted scoring (Category 20%, Colour 15%, Distinctive Features 25%, Description 20%, Location 10%, Date 10%) and highlights conflicting evidence.
3. **Guardian Proof-of-Ownership Protocol:** Isolates undisclosed identifying details server-side, challenges claimants with 2–4 non-leading questions, rejects contradictory or shotgun guesses deterministically, caps attempts, and supports manual custodian review.
4. **Recovery Center:** Suggests monitored campus handover hubs, sends in-app notifications, and closes cases only when **both** owner and finder confirm completion.
5. **Real-Time AI Activity Console:** Displays live execution logs, provider health checks, and fallback states with zero fabricated outcomes.

---

## Judge-Facing 3-Minute Demo Script

1. **Hook (20s):**
   Open TRACEBACK AI Overview (`Find what matters. Bring it back.`). Point out the problem: standard lost-and-found boards either leak sensitive details ("wallet with \$200 and dorm key") or let anyone claim a match.
2. **Discover & Report (30s):**
   Show **Discover Items** with seeded campus demo items (`Demo` badge). Click **Report an Item** to point out the *Private Identifying Details (Hidden from Public Discovery)* vault.
3. **Detective & Matchmaker (40s):**
   Click **Investigations** and open the *Black Leather Wallet (Bellroy)* match. Show the side-by-side Lost vs. Found dossiers, Detective Agent extraction confidence, and the 6-factor Matchmaker score breakdown—highlighting the explicit banner: *Similarity is a prioritisation signal, not proof of ownership.*
4. **Guardian Proof-of-Ownership Gate (50s):**
   Click **Initiate Ownership Verification**.
   - First, demonstrate **fraud prevention**: enter *"empty red pouch"* and submit. Guardian flags the contradiction, scores 0%, blocks recovery, and decrements remaining attempts.
   - Next, enter the true hidden traits (*"Red campus metro card and small brass mailbox key"*, *"Emerald green slim cardholder"*, *"Faint initials A.M."*). Guardian corroborates the evidence and unlocks Recovery.
5. **Supervised Recovery & Audit Trail (30s):**
   In **Recovery Center**, show the suggested *Central Library Main Security & Help Desk*, confirm handover for **Owner**, show status remains open awaiting Finder, then confirm **Finder** to close the case. Finish on **AI Activity** to show real logged executions across all four agents.

---

## LinkedIn Launch Post Draft

Traditional lost-and-found tools stop at keyword matching—which means either nobody finds their belongings, or anyone can claim someone else's.

For PROMPT WARS, we built **TRACEBACK AI**: an AI-powered lost-and-found investigation and recovery platform centered on a **Proof-of-Ownership Protocol**.

Instead of a single prompt wrapper, TRACEBACK AI orchestrates four specialized agents:
1. **Detective Agent** — extracts factual object traits from photos and descriptions without hallucinating unseen features.
2. **Matchmaker Agent** — ranks candidate pairs across 6 transparent weighted signals while flagging date or colour conflicts.
3. **Guardian Agent** — keeps undisclosed identifying details strictly private, challenges claimants with non-leading questions, and scores evidence deterministically to prevent fraud.
4. **Recovery Agent** — coordinates supervised public campus handovers and closes cases only after dual confirmation.

Built with React, Node.js, SQLite, OpenRouter, and Google Gemini.
Every lost item has a way back home.

#PromptWars #AI #MultiAgentSystems #CampusTech #FullStackEngineering
