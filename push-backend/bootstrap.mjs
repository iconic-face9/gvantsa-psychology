// Start a harmless status endpoint until credentials are securely configured.
import express from "express";
if (!process.env.FIREBASE_SERVICE_ACCOUNT_JSON) {
 const app=express();
 app.disable("x-powered-by");
 app.get("/health",(_,res)=>res.json({ok:true,configured:false}));
 app.use((_,res)=>res.status(503).json({ok:false,configured:false}));
 app.listen(Number(process.env.PORT)||10000,"0.0.0.0");
} else {
 await import("./server.mjs");
}
