leggiResidenza(window.Presenze.residenza());
window.Presenze.lingua(lingua);
window.aggiornaApp = () => ascolta && ascolta();
window.aggiornaResidenza = () => { leggiResidenza(window.Presenze.residenza()); viewResidente(); };
viewResidente();
