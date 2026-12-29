#!/bin/bash
# grava todas as tomadas em 1080p (duas filas em paralelo) e codifica cada uma em mp4
cd "$(dirname "$0")"
OUT=${TRAILER_OUT:-/tmp/trailer-frames}
(for t in t1 t2a t2b t3a t3a2 t3b; do node takes.cjs $t; done) > /tmp/trailer-q1.log 2>&1 &
(for t in t4a t4b t4c t4d t5a t5b t5c t6; do node takes.cjs $t; done) > /tmp/trailer-q2.log 2>&1 &
wait
