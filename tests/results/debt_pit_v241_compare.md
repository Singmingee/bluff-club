
### DESKTOP (desktop_1024x768) — spins ok=30 miss=0 ctxlost=2 errs=0  (baseline ok=30 miss=0 ctxlost=2 errs=0)
| 시점 | 구분 | geo | tex | calls | heap | dom | fxP | rp | rafP | iv | ag | as | ls | idleR | p95 | max | settled |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| S0_init | before | 111 | 58 | 92 | 41.29 | 407 | 0 | 0 | 1 | 3 | 3 | 1 | 3399 | 0 | None | None | False |
| S0_init | after | 99 | 69 | 65 | 38.85 | 418 | 0 | 0 | 1 | 3 | 3 | 1 | 3411 | 0 | None | None | True |
| S1_modals | before | 111 | 58 | 92 | 35.48 | 407 | 0 | 0 | 1 | 3 | 3 | 1 | 3399 | 0 | None | None | False |
| S1_modals | after | 99 | 69 | 65 | 40.65 | 418 | 0 | 0 | 1 | 3 | 3 | 1 | 3411 | 0 | None | None | True |
| S2_spin10 | before | 58 | 36 | 62 | 38.5 | 414 | 0 | 6 | 2 | 3 | 4 | 2 | 3460 | 0 | None | None | False |
| S2_spin10 | after | 38 | 38 | 39 | 37.49 | 421 | 20 | 0 | 2 | 3 | 4 | 2 | 3457 | 24 | None | None | False |
| S3_spin20 | before | 70 | 46 | 64 | 38.11 | 414 | 72 | 0 | 1 | 3 | 3 | 1 | 3425 | 0 | None | None | False |
| S3_spin20 | after | 78 | 69 | 55 | 35.98 | 428 | 0 | 0 | 1 | 3 | 5 | 3 | 3460 | 1 | None | None | True |
| S4_spin30 | before | 70 | 46 | 64 | 35.42 | 491 | 104 | 0 | 1 | 3 | 3 | 1 | 3691 | 0 | None | None | False |
| S4_spin30 | after | 76 | 67 | 55 | 42.69 | 511 | 0 | 0 | 1 | 3 | 4 | 2 | 3756 | 1 | None | None | True |
| S5_deadline3 | before | 70 | 46 | 64 | 35.27 | 485 | 104 | 0 | 1 | 3 | 3 | 1 | 3687 | 0 | None | None | False |
| S5_deadline3 | after | 76 | 67 | 55 | 35.91 | 502 | 0 | 0 | 1 | 3 | 5 | 3 | 3707 | 1 | None | None | True |
| S6_roundtrip | before | 70 | 46 | 64 | 35.92 | 485 | 104 | 0 | 1 | 3 | 3 | 1 | 3687 | 0 | None | None | False |
| S6_roundtrip | after | 76 | 67 | 55 | 35.88 | 501 | 0 | 0 | 1 | 3 | 8 | 5 | 3707 | 0 | None | None | True |

### MOBILE (mobile_390x844) — spins ok=30 miss=0 ctxlost=2 errs=0  (baseline ok=30 miss=0 ctxlost=2 errs=0)
| 시점 | 구분 | geo | tex | calls | heap | dom | fxP | rp | rafP | iv | ag | as | ls | idleR | p95 | max | settled |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| S0_init | before | 86 | 42 | 49 | 54.53 | 411 | 0 | 0 | 1 | 3 | 3 | 1 | 3407 | 0 | None | None | False |
| S0_init | after | 84 | 67 | 56 | 36 | 414 | 0 | 0 | 1 | 3 | 3 | 1 | 3419 | 0 | None | None | False |
| S1_modals | before | 86 | 42 | 49 | 33.48 | 411 | 0 | 0 | 1 | 3 | 3 | 1 | 3407 | 0 | None | None | False |
| S1_modals | after | 84 | 67 | 56 | 37.43 | 414 | 0 | 0 | 1 | 3 | 3 | 1 | 3419 | 0 | None | None | True |
| S2_spin10 | before | 86 | 42 | 39 | 34.72 | 418 | 72 | 0 | 1 | 3 | 3 | 1 | 3473 | 0 | None | None | False |
| S2_spin10 | after | 84 | 67 | 39 | 38.14 | 431 | 44 | 122 | 3 | 3 | 3 | 1 | 3463 | 7 | None | None | False |
| S3_spin20 | before | 46 | 36 | 45 | 40.11 | 416 | 80 | 53 | 2 | 3 | 3 | 0 | 3422 | 4 | None | None | False |
| S3_spin20 | after | 75 | 42 | 89 | 42.65 | 423 | 0 | 53 | 2 | 3 | 6 | 4 | 3456 | 0 | None | None | True |
| S4_spin30 | before | 129 | 102 | 44 | 36.95 | 487 | 80 | 0 | 1 | 3 | 3 | 0 | 3710 | 0 | None | None | False |
| S4_spin30 | after | 135 | 91 | 41 | 40.85 | 498 | 0 | 22 | 2 | 3 | 12 | 10 | 3754 | 1 | None | None | True |
| S5_deadline3 | before | 129 | 102 | 44 | 37.41 | 488 | 80 | 0 | 1 | 3 | 3 | 0 | 3709 | 0 | None | None | False |
| S5_deadline3 | after | 132 | 88 | 41 | 40.69 | 482 | 0 | 0 | 1 | 3 | 5 | 3 | 3743 | 1 | None | None | True |
| S6_roundtrip | before | 129 | 102 | 44 | 37.41 | 488 | 80 | 0 | 1 | 3 | 3 | 1 | 3709 | 0 | None | None | False |
| S6_roundtrip | after | 132 | 88 | 41 | 41.4 | 481 | 0 | 0 | 1 | 3 | 8 | 5 | 3743 | 0 | None | None | True |
