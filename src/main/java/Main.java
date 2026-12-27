import com.sun.net.httpserver.SimpleFileServer;

import java.io.UncheckedIOException;
import java.net.BindException;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.nio.file.Files;
import java.nio.file.Path;

/** 启动本地网页服务器。运行后在浏览器打开 http://localhost:8080 */
public class Main {
    public static void main(String[] args) {
        int port = args.length > 0 ? Integer.parseInt(args[0]) : 8080;
        Path web = Path.of("src/main/resources/web").toAbsolutePath();
        if (!Files.isDirectory(web)) {
            System.err.println("找不到 " + web + "\n请把运行配置的 Working directory 设为 cms-ui 目录");
            System.exit(1);
        }
        var address = new InetSocketAddress(InetAddress.getLoopbackAddress(), port);
        try {
            SimpleFileServer.createFileServer(address, web, SimpleFileServer.OutputLevel.NONE).start();
        } catch (UncheckedIOException e) {
            if (!(e.getCause() instanceof BindException)) throw e;
            System.err.println("端口 " + port + " 已被占用，程序可能已经在运行。");
            System.err.println("可以直接打开 http://localhost:" + port + "，或先点 IDEA 的红色停止按钮再重新运行。");
            System.exit(1);
        }
        System.out.println("已启动: http://localhost:" + port);
    }
}
