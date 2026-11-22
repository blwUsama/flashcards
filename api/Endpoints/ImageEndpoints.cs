using Microsoft.Extensions.FileProviders;

namespace Flashcards.Api.Endpoints;

public record ImageUploaded(string Path);

public static class ImageEndpoints
{
    public const string UrlPrefix = "/api/images";
    public const long MaxBytes = 10 * 1024 * 1024; // 10 MB
    public static readonly HashSet<string> AllowedExtensions = [".jpg", ".jpeg", ".png", ".gif", ".webp"];

    /// <summary>Folder for uploaded files (config "Uploads:Path", relative to the API folder).</summary>
    public static string UploadsFolder(IWebHostEnvironment env, IConfiguration config) =>
        Path.Combine(env.ContentRootPath, config["Uploads:Path"] ?? "uploads");

    public static void MapImageEndpoints(this WebApplication app)
    {
        var folder = UploadsFolder(app.Environment, app.Configuration);
        Directory.CreateDirectory(folder);

        // GET /api/images/<file> serves the uploaded files.
        app.UseStaticFiles(new StaticFileOptions
        {
            FileProvider = new PhysicalFileProvider(folder),
            RequestPath = UrlPrefix,
        });

        // POST /api/images (multipart form, field "file") -> { path: "/api/images/<file>" }
        app.MapPost(UrlPrefix, async (IFormFile? file) =>
        {
            var extension = Path.GetExtension(file?.FileName ?? "").ToLowerInvariant();
            var error =
                file is null || file.Length == 0 ? "No file uploaded." :
                file.Length > MaxBytes ? "File is larger than 10 MB." :
                !AllowedExtensions.Contains(extension) || !file.ContentType.StartsWith("image/")
                    ? "Only JPG, PNG, GIF and WebP images are allowed." :
                null;
            if (error is not null)
                return Results.ValidationProblem(new Dictionary<string, string[]> { ["file"] = [error] });

            var fileName = $"{Guid.NewGuid():N}{extension}";
            await using (var stream = File.Create(Path.Combine(folder, fileName)))
            {
                await file!.CopyToAsync(stream);
            }

            var path = $"{UrlPrefix}/{fileName}";
            return Results.Created(path, new ImageUploaded(path));
        })
        .DisableAntiforgery(); // local JSON API, no cookies/forms to protect
    }
}
