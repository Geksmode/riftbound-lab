// Comptage des situations des règles VOD (RB_VOD_LOG=1) : vod_compte <graine0> <parties> <version> [mode]
fn main() {
    std::env::set_var("RB_VOD_LOG", "1");
    let a: Vec<String> = std::env::args().skip(1).collect();
    let s0: i64 = a[0].parse().unwrap();
    let n: i64 = a[1].parse().unwrap();
    let v = a[2].clone();
    let mode = a.get(3).cloned().unwrap_or("meta".into());
    let next = std::sync::Arc::new(std::sync::atomic::AtomicI64::new(0));
    let hs: Vec<_> = (0..6)
        .map(|_| {
            let (next, v, mode) = (next.clone(), v.clone(), mode.clone());
            std::thread::spawn(move || loop {
                let i = next.fetch_add(1, std::sync::atomic::Ordering::SeqCst);
                if i >= n {
                    break;
                }
                let p = riftbound::outils::exp_search::play(s0 + i, &mode, &v, &v);
                eprintln!("partie {} : {:?} / {:?}", s0 + i, p.legends, p.w);
            })
        })
        .collect();
    for h in hs {
        h.join().unwrap();
    }
    for (k, x) in riftbound::vod::stats() {
        println!("{x:6}  {k}");
    }
}
