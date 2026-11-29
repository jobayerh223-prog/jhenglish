.class public Lcom/jh/english/AppClient;
.super Landroid/webkit/WebViewClient;
.source "AppClient.java"

.field private act:Landroid/app/Activity;

.method public constructor <init>(Landroid/app/Activity;)V
    .locals 0
    invoke-direct {p0}, Landroid/webkit/WebViewClient;-><init>()V
    iput-object p1, p0, Lcom/jh/english/AppClient;->act:Landroid/app/Activity;
    return-void
.end method

.method public shouldOverrideUrlLoading(Landroid/webkit/WebView;Ljava/lang/String;)Z
    .locals 3
    const-string v0, "file:"
    invoke-virtual {p2, v0}, Ljava/lang/String;->startsWith(Ljava/lang/String;)Z
    move-result v0
    if-eqz v0, :external
    const/4 v0, 0x0
    return v0
    :external
    new-instance v0, Landroid/content/Intent;
    iget-object v1, p0, Lcom/jh/english/AppClient;->act:Landroid/app/Activity;
    const-class v2, Lcom/jh/english/PlayerActivity;
    invoke-direct {v0, v1, v2}, Landroid/content/Intent;-><init>(Landroid/content/Context;Ljava/lang/Class;)V
    const-string v2, "url"
    invoke-virtual {v0, v2, p2}, Landroid/content/Intent;->putExtra(Ljava/lang/String;Ljava/lang/String;)Landroid/content/Intent;
    invoke-virtual {v1, v0}, Landroid/app/Activity;->startActivity(Landroid/content/Intent;)V
    const/4 v0, 0x1
    return v0
.end method
