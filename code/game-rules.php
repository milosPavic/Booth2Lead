<?php
declare(strict_types=1);

// Keep the original three sources valid for drafts created before optional games.
const CORE_GAMES = ['puzzle','match','twentyOne'];
const OPTIONAL_GAMES = ['wheel','scratch','quiz','reaction','differences','productMatch'];
const SHOW_GAMES = [...CORE_GAMES,...OPTIONAL_GAMES];
