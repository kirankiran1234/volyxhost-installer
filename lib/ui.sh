#!/usr/bin/env bash
# Terminal look: colours, banner, boxes, spinner steps and prompts.
# Prompts read from /dev/tty so the installer also works when piped from curl.

if [[ -t 1 && "${NO_COLOR:-}" == "" ]]; then
  C_RESET=$'\e[0m'; C_BOLD=$'\e[1m'; C_DIM=$'\e[2m'
  C_WHITE=$'\e[97m'; C_GREY=$'\e[38;5;245m'; C_MUTED=$'\e[38;5;103m'
  C_ACCENT=$'\e[38;5;111m'; C_VIOLET=$'\e[38;5;141m'; C_CYAN=$'\e[38;5;81m'
  C_GREEN=$'\e[38;5;78m'; C_AMBER=$'\e[38;5;221m'; C_RED=$'\e[38;5;203m'
  C_BG_ACCENT=$'\e[48;5;61m'
else
  C_RESET=""; C_BOLD=""; C_DIM=""; C_WHITE=""; C_GREY=""; C_MUTED=""; C_ACCENT=""; C_VIOLET=""
  C_CYAN=""; C_GREEN=""; C_AMBER=""; C_RED=""; C_BG_ACCENT=""
fi

TTY=/dev/tty
[[ -r /dev/tty ]] || TTY=/dev/stdin
STEP_NOW=0
STEP_TOTAL=0

ui_clear() { [[ -t 1 ]] && printf '\e[2J\e[H'; }

ui_banner() {
  local -a lines=(
    "██╗   ██╗ ██████╗ ██╗  ██╗   ██╗██╗  ██╗██╗  ██╗ ██████╗ ███████╗████████╗"
    "██║   ██║██╔═══██╗██║  ╚██╗ ██╔╝╚██╗██╔╝██║  ██║██╔═══██╗██╔════╝╚══██╔══╝"
    "██║   ██║██║   ██║██║   ╚████╔╝  ╚███╔╝ ███████║██║   ██║███████╗   ██║   "
    "╚██╗ ██╔╝██║   ██║██║    ╚██╔╝   ██╔██╗ ██╔══██║██║   ██║╚════██║   ██║   "
    " ╚████╔╝ ╚██████╔╝███████╗██║   ██╔╝ ██╗██║  ██║╚██████╔╝███████║   ██║   "
    "  ╚═══╝   ╚═════╝ ╚══════╝╚═╝   ╚═╝  ╚═╝╚═╝  ╚═╝ ╚═════╝ ╚══════╝   ╚═╝   "
  )
  local -a shades=(81 75 111 105 141 177)
  local cols i
  cols=$(tput cols 2>/dev/null || echo 100)
  echo
  if (( cols >= 80 )); then
    for i in "${!lines[@]}"; do
      if [[ -n "$C_RESET" ]]; then printf '  \e[38;5;%sm%s%s\n' "${shades[$i]}" "${lines[$i]}" "$C_RESET"; else printf '  %s\n' "${lines[$i]}"; fi
    done
  else
    printf '  %s%sV O L Y X H O S T%s\n' "$C_BOLD" "$C_ACCENT" "$C_RESET"
  fi
  printf '  %sPanel installer%s %s·%s %sPterodactyl %s + Blueprint + VolyxHost theme%s\n\n' \
    "$C_WHITE$C_BOLD" "$C_RESET" "$C_GREY" "$C_RESET" "$C_MUTED" "${PANEL_VERSION#v}" "$C_RESET"
}

# Box drawing ---------------------------------------------------------------
ui_box_width() { echo 70; }

ui_box_top() {
  local title="${1:-}" w; w=$(ui_box_width)
  if [[ -n "$title" ]]; then
    local pad=$(( w - ${#title} - 5 ))
    printf '  %s╭─ %s%s%s%s %s╮%s\n' "$C_GREY" "$C_WHITE$C_BOLD" "$title" "$C_RESET" "$C_GREY" "$(printf '─%.0s' $(seq 1 "$pad"))" "$C_RESET"
  else
    printf '  %s╭%s╮%s\n' "$C_GREY" "$(printf '─%.0s' $(seq 1 $((w - 2))))" "$C_RESET"
  fi
}

ui_box_line() {
  # ui_box_line "<plain text>" ["<coloured text>"]  (plain text is used to measure width)
  local plain="$1" shown="${2:-$1}" w; w=$(ui_box_width)
  local pad=$(( w - 4 - ${#plain} ))
  (( pad < 0 )) && pad=0
  printf '  %s│%s %s%*s %s│%s\n' "$C_GREY" "$C_RESET" "$shown" "$pad" "" "$C_GREY" "$C_RESET"
}

ui_box_sep() { local w; w=$(ui_box_width); printf '  %s├%s┤%s\n' "$C_GREY" "$(printf '─%.0s' $(seq 1 $((w - 2))))" "$C_RESET"; }
ui_box_bottom() { local w; w=$(ui_box_width); printf '  %s╰%s╯%s\n' "$C_GREY" "$(printf '─%.0s' $(seq 1 $((w - 2))))" "$C_RESET"; }

# Messages ------------------------------------------------------------------
ui_info()  { printf '  %s›%s %s\n' "$C_ACCENT" "$C_RESET" "$*"; }
ui_ok()    { printf '  %s✔%s %s\n' "$C_GREEN" "$C_RESET" "$*"; }
ui_warn()  { printf '  %s!%s %s%s%s\n' "$C_AMBER" "$C_RESET" "$C_AMBER" "$*" "$C_RESET"; }
ui_error() { printf '  %s✖%s %s%s%s\n' "$C_RED" "$C_RESET" "$C_RED" "$*" "$C_RESET" >&2; }
ui_section() { printf '\n  %s%s %s %s\n\n' "$C_BG_ACCENT$C_WHITE$C_BOLD" "" "$*" "$C_RESET"; }

# Prompts -------------------------------------------------------------------
ui_ask() {
  # ui_ask VAR "Question" "default"
  local __var="$1" question="$2" def="${3:-}" answer
  if [[ -n "$def" ]]; then
    printf '  %s?%s %s %s(%s)%s: ' "$C_VIOLET" "$C_RESET" "$question" "$C_GREY" "$def" "$C_RESET" >"$TTY"
  else
    printf '  %s?%s %s: ' "$C_VIOLET" "$C_RESET" "$question" >"$TTY"
  fi
  IFS= read -r answer <"$TTY" || answer=""
  [[ -z "$answer" ]] && answer="$def"
  printf -v "$__var" '%s' "$answer"
}

ui_ask_secret() {
  local __var="$1" question="$2" hint="${3-leave empty to generate one}" answer
  if [[ -n "$hint" ]]; then
    printf '  %s?%s %s %s(%s)%s: ' "$C_VIOLET" "$C_RESET" "$question" "$C_GREY" "$hint" "$C_RESET" >"$TTY"
  else
    printf '  %s?%s %s: ' "$C_VIOLET" "$C_RESET" "$question" >"$TTY"
  fi
  IFS= read -rs answer <"$TTY" || answer=""
  printf '\n' >"$TTY"
  printf -v "$__var" '%s' "$answer"
}

ui_confirm() {
  # ui_confirm "Question" [default y|n]
  local question="$1" def="${2:-y}" answer hint="Y/n"
  [[ "$def" == "n" ]] && hint="y/N"
  if [[ "${VOLYX_YES:-0}" == "1" ]]; then return 0; fi
  printf '  %s?%s %s %s[%s]%s ' "$C_VIOLET" "$C_RESET" "$question" "$C_GREY" "$hint" "$C_RESET" >"$TTY"
  IFS= read -r answer <"$TTY" || answer=""
  answer="${answer:-$def}"
  [[ "$answer" =~ ^[Yy] ]]
}

# Steps with a spinner --------------------------------------------------------
ui_steps() { STEP_TOTAL="$1"; STEP_NOW=0; }

# run_step "Label" command args...   (output goes to the log; a spinner shows progress)
run_step() {
  local label="$1"; shift
  STEP_NOW=$((STEP_NOW + 1))
  local counter=""
  (( STEP_TOTAL > 0 )) && counter="$(printf '%s[%2d/%d]%s ' "$C_GREY" "$STEP_NOW" "$STEP_TOTAL" "$C_RESET")"
  log "==> STEP: $label"
  if [[ "${VOLYX_DRY_RUN:-0}" == "1" ]]; then
    printf '  %s%s○%s %s %s(dry run: %s)%s\n' "$counter" "$C_ACCENT" "$C_RESET" "$label" "$C_GREY" "$*" "$C_RESET"
    return 0
  fi
  local start=$SECONDS
  # Each step stops at its first failing command.
  ( set -Eeo pipefail; unset DRY_RUN; "$@" ) >>"$LOG_FILE" 2>&1 &
  local pid=$! frames='⠋⠙⠹⠸⠼⠴⠦⠧⠇⠏' i=0
  if [[ -t 1 ]]; then
    while kill -0 "$pid" 2>/dev/null; do
      printf '\r  %s%s%s%s %s %s%ss%s ' "$counter" "$C_ACCENT" "${frames:i++%10:1}" "$C_RESET" "$label" "$C_GREY" "$((SECONDS - start))" "$C_RESET"
      sleep 0.12
    done
  fi
  local rc=0
  wait "$pid" || rc=$?
  local took=$((SECONDS - start))
  if (( rc == 0 )); then
    printf '\r\e[K  %s%s✔%s %s %s%ss%s\n' "$counter" "$C_GREEN" "$C_RESET" "$label" "$C_GREY" "$took" "$C_RESET"
    return 0
  fi
  printf '\r\e[K  %s%s✖%s %s %s(failed after %ss)%s\n' "$counter" "$C_RED" "$C_RESET" "$label" "$C_GREY" "$took" "$C_RESET"
  echo
  printf '  %sLast lines of %s:%s\n' "$C_GREY" "$LOG_FILE" "$C_RESET"
  tail -n 15 "$LOG_FILE" | sed 's/^/    /'
  echo
  return "$rc"
}

# Like run_step but stops the installer when the step fails.
must_step() {
  run_step "$@" || die "Step failed: $1. Full log: $LOG_FILE"
}
