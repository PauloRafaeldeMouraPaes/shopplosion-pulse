@AGENTS.md

(task-observer activation block — template of v3.15.0)
Before the first tool call of any session, the first turn after a
compaction included, and before writing or proposing a plan, invoke the
task-observer skill AND run its Session Start Protocol: loading alone
activates nothing, and a harness note not to re-execute earlier skills does
not cover this protocol. The first call is one batch: an `ls` of the
workspace path below, the skill load and its per-skill lookup,
  bash "/home/claude/shopplosion-pulse/.claude/skills/task-observer/scripts/skill-load.sh" "/home/claude/shopplosion-pulse/.task-observer" task-observer
with both paths filled in at install. A host that requires its plan call
first puts it in that batch, the protocol as its first item, revised after
the scan. Every turn with a tool call counts,
however simple it looks. Report a step you did not run in one line before
the answer when the user can act on it; every skipped step is recorded in
skill-observations/session-starts.log for the user. If the skill does not
resolve, tell the user in your first reply, never only in a log, naming the
probe (the skill listing, or the directory on disk); re-check the listing
on every later turn with a tool call and run the protocol the first time it
resolves. On disk but unlisted, or refused ("Unknown skill"): read its
SKILL.md directly and run the protocol; that is the activation, said once.
The skill is pinned in this repository at .claude/skills/task-observer; the
plugin cache copy, when a host loads the project plugins, takes precedence.

After each task, list this session's observation records and append, in the
same turn, a one-line summary of it to skill-observations/checkpoints.log
(ids and titles, or "none logged" plus one line per user correction and per
incident, each with why it is not an observation), never from memory. The
reply names what was logged, or that nothing was, in one line; details are
in that file. It catches a skill that never ran.

The task-observer workspace for this project (the folder that CONTAINS
skill-observations/, not skill-observations/ itself) is:
  /home/claude/shopplosion-pulse/.task-observer
Every path the skill uses derives from that root, never from the working
directory. A subagent dispatched by a session that runs this protocol, or
a run whose environment sets TASK_OBSERVER_ROLE=child, does not run it and
does not write to the log; it reports its findings to its caller. Another
agent tool that reads this file only as a fallback for its own rules
skips this block.

Runs that cannot write here or get an approval answered write their output to:
  none
